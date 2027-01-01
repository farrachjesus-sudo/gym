import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/domain/timerEngine';
import * as R from '../src/domain/rules';
import { monthKey, monthlyRanking, shiftMonth, shortName } from '../src/domain/ranking';
import { EXERCISES } from '../src/data/seed';
import { formatCRC, parseCRC, ENROLLMENT_FEE_CRC } from '../src/domain/money';
import type { Booking, Enrollment, Payment, TrainingSession, User } from '../src/domain/models';
import { cleanUsername, internalEmail, internalName, isUsername, shownEmail, shownName } from '../src/domain/rules';
import { advice, intakeText, RED_FLAGS } from '../src/domain/physio';
import { streak, trainingDates } from '../src/domain/streak';
import { buildClientNotices, buildPhysioNotices } from '../src/domain/clientNotices';
import { monthGrid } from '../src/utils/dates';

const cfg: T.TimerConfig = { prepSec: 10, workSec: 60, restSec: 30, cycles: 3, exercises: ['JAB-CROSS', 'SENTADILLAS'] };

test('fases: prep + (2 trabajos + descansos) × 3, sin descanso final', () => {
  const phases = T.buildPhases(cfg);
  assert.equal(phases[0].kind, 'prep');
  assert.equal(phases.filter((p) => p.kind === 'work').length, 6);
  assert.equal(phases.filter((p) => p.kind === 'rest').length, 5);
  assert.equal(phases[phases.length - 1].kind, 'work');
  assert.equal(T.totalDurationMs(phases), (10 + 6 * 60 + 5 * 30) * 1000);
});

test('snapshot: pantalla de preparación muestra ejercicio y siguiente', () => {
  const phases = T.buildPhases(cfg);
  const run = T.start(0);
  const s = T.snapshot(phases, run, 1000, cfg.cycles);
  assert.equal(s.phase?.kind, 'prep');
  assert.equal(s.exercise, 'JAB-CROSS');
  assert.equal(s.next, 'SENTADILLAS');
  assert.equal(s.cycle, 1);
  assert.equal(T.formatClock(s.remainingMs), '0:09');
});

test('snapshot: tiempo real, no ticks — salto en segundo plano cae en la fase correcta', () => {
  const phases = T.buildPhases(cfg);
  const run = T.start(0);
  // 10 prep + 60 trabajo + 30 descanso + 60 trabajo + 5 s del siguiente descanso
  const s = T.snapshot(phases, run, (10 + 60 + 30 + 60 + 5) * 1000, cfg.cycles);
  assert.equal(s.phase?.kind, 'rest');
  assert.equal(s.cycle, 1);
  assert.equal(s.exercise, 'JAB-CROSS'); // próximo ejercicio tras el descanso
  assert.equal(T.formatClock(s.remainingMs), '0:25');
});

test('pausar congela el tiempo; continuar lo retoma', () => {
  const phases = T.buildPhases(cfg);
  let run = T.start(0);
  run = T.pause(run, 5000);
  const a = T.snapshot(phases, run, 999999, cfg.cycles);
  assert.equal(a.totalElapsedMs, 5000);
  run = T.resume(run, 100000);
  const b = T.snapshot(phases, run, 102000, cfg.cycles);
  assert.equal(b.totalElapsedMs, 7000);
});

test('termina al agotar el tiempo', () => {
  const phases = T.buildPhases(cfg);
  const s = T.snapshot(phases, T.start(0), 10_000_000, cfg.cycles);
  assert.equal(s.status, 'finished');
  assert.equal(s.next, null);
});

test('config inválida se sanea', () => {
  const c = T.sanitizeConfig({ prepSec: -4, workSec: 0, restSec: 5, cycles: 0, exercises: ['  '] });
  assert.deepEqual(c, { prepSec: 0, workSec: 5, restSec: 5, cycles: 1, exercises: ['TRABAJO'] });
});

test('formatCRC / parseCRC', () => {
  assert.equal(formatCRC(ENROLLMENT_FEE_CRC), '₡2.500');
  assert.equal(formatCRC(1250000), '₡1.250.000');
  assert.equal(parseCRC('₡2.000'), 2000);
  assert.equal(parseCRC('abc'), null);
});

const client = (id: string, status: User['status'] = 'active'): User => ({
  id, role: 'client', email: `${id}@x.cr`, name: id, phone: '', passwordHash: '', salt: '', status,
  mustChangePassword: false, failedLogins: 0, createdAt: '',
});
const admin: User = { ...client('admin'), role: 'admin' };
const future = new Date(Date.now() + 86400000).toISOString();
const group: TrainingSession = {
  id: 's1', title: 'Boxeo', modality: 'grupo', area: 'boxeo', startsAt: future, durationMin: 60,
  capacity: 10, location: '', notes: '', cancelled: false,
};

test('grupo reducido: nunca más de 6 plazas aunque se configure más', () => {
  assert.equal(R.clampCapacity('grupo', 10), 6);
  const bookings: Booking[] = Array.from({ length: 6 }, (_, i) => ({
    id: `b${i}`, sessionId: 's1', clientId: `c${i}`, status: 'reservada' as const, createdAt: '',
  }));
  assert.equal(R.seatsLeft(group, bookings), 0);
  const r = R.canBook(group, client('c9'), bookings, Date.now());
  assert.equal(r.ok, false);
  // Una cancelación libera plaza
  bookings[0].status = 'cancelada';
  assert.equal(R.canBook(group, client('c9'), bookings, Date.now()).ok, true);
});

test('no se reserva dos veces ni con cuenta suspendida', () => {
  const bookings: Booking[] = [{ id: 'b', sessionId: 's1', clientId: 'c1', status: 'reservada', createdAt: '' }];
  assert.equal(R.canBook(group, client('c1'), bookings, Date.now()).ok, false);
  assert.equal(R.canBook(group, client('c2', 'suspended'), [], Date.now()).ok, false);
  assert.equal(R.canSetCapacity({ ...group, capacity: 6 }, 7, []).ok, false);
});

const enrollment: Enrollment = {
  id: 'e1', fullName: 'Ana', email: 'a@x.cr', phone: '88888888', goal: '', experience: '', modality: 'grupo',
  relevantInfo: '', consentGiven: true, feeCRC: 2500, status: 'pendiente_pago', createdAt: '', updatedAt: '',
};
const pay = (status: Payment['status'], amount = 2500): Payment => ({
  id: 'p', enrollmentId: 'e1', payerName: 'Ana', concept: 'inscripcion', amountCRC: amount, method: 'sinpe_movil',
  reference: '', paidAt: '', status, provider: 'manual', recordedBy: 'admin', createdAt: '', notes: '',
});

test('inscripción: no pasa a pagada sin pago confirmado por el admin', () => {
  assert.equal(R.checkEnrollmentTransition(enrollment, 'pagada', [], admin).ok, false);
  assert.equal(R.checkEnrollmentTransition(enrollment, 'pagada', [pay('registrado')], admin).ok, false);
  assert.equal(R.checkEnrollmentTransition(enrollment, 'pagada', [pay('confirmado', 1000)], admin).ok, false);
  assert.equal(R.checkEnrollmentTransition(enrollment, 'pagada', [pay('confirmado')], admin).ok, true);
  // Un cliente nunca puede marcarla
  assert.equal(R.checkEnrollmentTransition(enrollment, 'pagada', [pay('confirmado')], client('c1')).ok, false);
});

test('validaciones de formulario', () => {
  assert.ok(R.isEmail('coach@farrach.cr'));
  assert.ok(!R.isEmail('coach@'));
  assert.ok(R.isPhoneCR('+506 8888-8888'));
  assert.ok(R.isPhoneCR('88888888'));
  assert.ok(!R.isPhoneCR('123'));
  assert.ok(R.passwordProblems('corta1'));
  assert.equal(R.passwordProblems('Entrenamiento2026'), null);
});

test('pago con tarjeta: referencia y enlace de pago', () => {
  assert.equal(R.enrollmentReference('6f2e9d7b-4d7b-4873-bbc2-dcf130bbde39'), 'FP-6F2E9D');
  assert.deepEqual(R.normalizePaymentInfo({ cardPaymentUrl: '  https://pagos.ejemplo.com/l/abc?x=1 ' }), { cardPaymentUrl: 'https://pagos.ejemplo.com/l/abc?x=1' });
  assert.deepEqual(R.normalizePaymentInfo({ cardPaymentUrl: '  ' }), { cardPaymentUrl: '' });
  assert.throws(() => R.normalizePaymentInfo({ cardPaymentUrl: 'http://pagos.ejemplo.com/l' }), /https/);
  assert.throws(() => R.normalizePaymentInfo({ cardPaymentUrl: 'javascript:alert(1)' }), /https/);
  assert.throws(() => R.normalizePaymentInfo({ cardPaymentUrl: 'https://pagos.ejemplo.com/a b' }), /espacios/);
  assert.throws(() => R.normalizePaymentInfo({ cardPaymentUrl: 'https://x.com/' + 'a'.repeat(500) }), /largo/);
});

test('música del entrenador: fuentes válidas y no válidas', () => {
  const m = (source: string, title = 'Mi pista') => ({ enabled: true, tracks: { preparacion: { title, source }, entrenamiento: { title: '', source: '' }, finalizacion: { title: '', source: '' } } });
  assert.deepEqual(R.normalizeMusicSettings(m(' https://audio.ejemplo.com/a.mp3 ', '  Mi   pista '), { allowFile: false }).tracks.preparacion, { title: 'Mi pista', source: 'https://audio.ejemplo.com/a.mp3' });
  assert.equal(R.normalizeMusicSettings(m('storage:music/preparacion-1.mp3'), { allowFile: false }).tracks.preparacion.source, 'storage:music/preparacion-1.mp3');
  assert.equal(R.normalizeMusicSettings(m('file:///data/musica/a.mp3'), { allowFile: true }).tracks.preparacion.source, 'file:///data/musica/a.mp3');
  assert.throws(() => R.normalizeMusicSettings(m('file:///data/a.mp3'), { allowFile: false }), /https/);
  assert.throws(() => R.normalizeMusicSettings(m('http://audio.ejemplo.com/a.mp3'), { allowFile: false }), /https/);
  assert.throws(() => R.normalizeMusicSettings(m('javascript:alert(1)'), { allowFile: true }), /https/);
  // Sin fuente = pista original, sin título.
  assert.deepEqual(R.normalizeMusicSettings(m('', 'x'), { allowFile: false }).tracks.preparacion, { title: '', source: '' });
  assert.equal(R.normalizeMusicSettings({ ...m(''), enabled: false }, { allowFile: false }).enabled, false);
});

test('catálogo: ejercicios sin repetir y completos', () => {
  const ids = EXERCISES.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(EXERCISES.length >= 80);
  for (const e of EXERCISES) assert.ok(e.name && e.category && e.instructions.length && e.safety.length, e.id);
  for (const c of ['Piernas', 'Brazos', 'Saco de arena', 'Balón medicinal', 'Kettlebell', 'Bandas elásticas', 'Cuerdas de batalla']) {
    assert.ok(EXERCISES.some((e) => e.category === c), c);
  }
});

test('ranking mensual: puntos, topes, desempate y mes de Costa Rica', () => {
  const u = (id: string, name: string) => ({ id, name, role: 'client' }) as User;
  const set = (n: number) => Array.from({ length: n }, () => ({ reps: 10, loadKg: 20 }));
  const log = (clientId: string, date: string, sets: number, completed = true) => ({ id: clientId + date + sets, clientId, title: 'x', date, entries: [{ exerciseId: 'e', sets: set(sets) }], completed, notes: '' });
  const sessions = [{ id: 's1', startsAt: '2026-12-05T15:00:00Z' }, { id: 's2', startsAt: '2027-01-01T05:00:00Z' }] as TrainingSession[];
  const r = monthlyRanking({
    month: '2026-12',
    clients: [u('a', 'Ana Rodríguez'), u('b', 'Beto Solís'), u('c', 'Caro Mora'), { id: 'x', name: 'Admin', role: 'admin' } as User],
    sessions,
    bookings: [
      { id: '1', sessionId: 's1', clientId: 'a', status: 'asistio', createdAt: '' },
      { id: '2', sessionId: 's1', clientId: 'b', status: 'reservada', createdAt: '' },
      // 31 dic 23:00 en Costa Rica = 1 ene 05:00 UTC → cuenta en diciembre
      { id: '3', sessionId: 's2', clientId: 'b', status: 'asistio', createdAt: '' },
    ] as Booking[],
    logs: [
      log('a', '2026-12-10T14:00:00Z', 30), log('a', '2026-12-10T20:00:00Z', 5), // mismo día: 1 día, series topadas a 20
      log('b', '2026-12-11T14:00:00Z', 10),
      log('c', '2026-12-12T14:00:00Z', 50, false), // no completado: no cuenta
      log('c', '2026-11-30T14:00:00Z', 10), // otro mes
    ],
    measurements: [1, 2, 3].map((d) => ({ id: 'm' + d, clientId: 'c', date: `2026-12-0${d}T15:00:00Z`, notes: '' })),
  });
  assert.equal(r.length, 3);
  const by = Object.fromEntries(r.map((x) => [x.clientId, x]));
  assert.deepEqual([by.a.points, by.a.attendances, by.a.workoutDays, by.a.sets], [15 + 10 + 20, 1, 1, 20]);
  assert.deepEqual([by.b.points, by.b.attendances, by.b.workoutDays, by.b.sets], [15 + 10 + 10, 1, 1, 10]);
  assert.deepEqual([by.c.points, by.c.measurementDays], [10, 2]);
  assert.deepEqual(r.map((x) => [x.clientId, x.place]), [['a', 1], ['b', 2], ['c', 3]]);
  // Empate real: comparten lugar.
  const t = monthlyRanking({ month: '2026-12', clients: [u('a', 'A'), u('b', 'B')], sessions: [], bookings: [], logs: [log('a', '2026-12-10T14:00:00Z', 1), log('b', '2026-12-10T14:00:00Z', 1)], measurements: [] });
  assert.deepEqual(t.map((x) => x.place), [1, 1]);
  assert.equal(monthKey('2027-01-01T05:59:00Z'), '2026-12');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shortName('Ana Rodríguez Mora'), 'Ana R.');
});

test('inscripción gratuita: solo cuenta si el administrador la marca como cortesía', () => {
  const e = { id: 'e1', feeCRC: 2000, status: 'pendiente_pago' } as Enrollment;
  const admin = { id: 'a', role: 'admin' } as User;
  assert.equal(R.isEnrollmentFeeCovered(e, []), false);
  assert.equal(R.checkEnrollmentTransition(e, 'pagada', [], admin).ok, false);
  assert.equal(R.isEnrollmentFeeCovered({ ...e, free: true }, []), true);
  assert.equal(R.checkEnrollmentTransition({ ...e, free: true }, 'pagada', [], admin).ok, true);
  assert.equal(R.checkEnrollmentTransition({ ...e, free: true }, 'pagada', [], { id: 'c', role: 'client' } as User).ok, false);
});

test('mensualidad: estado según la fecha de Costa Rica', async () => {
  const { membership, monthlyReference } = await import('../src/domain/rules');
  const now = Date.parse('2026-12-26T15:00:00Z'); // 9:00 a. m. en Costa Rica
  assert.deepEqual(membership(undefined, now), { state: 'sin_vencimiento', days: 0 });
  assert.deepEqual(membership('2026-12-31T05:59:59Z', now), { state: 'al_dia', days: 4 });
  assert.deepEqual(membership('2026-12-30T05:59:59Z', now), { state: 'al_dia', days: 3 });
  assert.deepEqual(membership('2026-12-29T05:59:59Z', now), { state: 'por_vencer', days: 2 });
  assert.deepEqual(membership('2026-12-27T05:59:59Z', now), { state: 'por_vencer', days: 0 });
  assert.equal(membership('2026-12-26T05:59:59Z', now).state, 'vencida');
  assert.equal(monthlyReference('ab12cd34-0000-4000-8000-000000000000'), 'MES-AB12CD');
});

test('avisos del entrenador: uno por suscripción o pago, sin repetir ni avisar de lo antiguo', async () => {
  const { buildNotices, newSince } = await import('../src/domain/notices');
  const base = {
    users: [{ id: 'u1', name: 'Ana Mora' }],
    enrollments: [{ id: 'e1', fullName: 'Ana Mora', createdAt: '2026-12-26T10:00:00.000Z', feeCRC: 2500 }, { id: 'e0', fullName: 'Cliente eliminado', createdAt: '2026-12-26T09:00:00.000Z', feeCRC: 2500 }],
    claims: [{ id: 'c1', userId: 'u1', kind: 'mensualidad' as const, photo: 'x', createdAt: '2026-12-26T11:00:00.000Z' }],
    payments: [{ id: 'p1', payerName: 'Ana', concept: 'inscripcion', amountCRC: 2500, provider: 'manual', status: 'confirmado', confirmedAt: '2026-12-26T12:00:00.000Z' }],
  };
  const n = buildNotices(base);
  assert.deepEqual(n.map((x) => x.id), ['avi-c1', 'ins-e1'], 'ni eliminados ni pagos que registró el propio entrenador');
  assert.match(n[1].body, /Ana Mora.*₡2\.500/);
  const first = newSince(n, null);
  assert.equal(first.fresh.length, 0);
  const more = buildNotices({ ...base, enrollments: [...base.enrollments, { id: 'e2', fullName: 'Beto', createdAt: '2026-12-26T13:00:00.000Z', feeCRC: 2500 }] });
  const second = newSince(more, first.mark);
  assert.deepEqual(second.fresh.map((x) => x.id), ['ins-e2']);
  assert.equal(newSince(more, second.mark).fresh.length, 0, 'no se repite');
  assert.equal(newSince(n, newSince([], null).mark).fresh.length, 2, 'instalada sin clientes: avisa desde el primero');
});

test('reloj: no retrocede ni salta si cambia la hora, y recupera el tiempo dormido', async () => {
  const { createClock } = await import('../src/domain/clock');
  let mono = 0, wall = 1_000_000;
  const c = createClock(() => mono, () => wall);
  mono += 5000; wall -= 3_600_000; // el teléfono atrasa la hora con la app abierta
  assert.equal(c.now(), 5000);
  c.hide(); mono += 60_000; wall += 60_000; c.show(); // segundo plano normal: no suma dos veces
  assert.equal(c.now(), 65_000);
  c.hide(); mono += 2000; wall += 90_000; c.show(); // dormido: el reloj contó 2 s de 90 s
  assert.equal(c.now(), 155_000);
  c.show(); assert.equal(c.now(), 155_000);
});

test('recuperar un entrenamiento cerrado por el sistema: en pausa y con el tiempo correcto', () => {
  const saved = T.saveRun(T.start(1000), 21_000, 500_000);
  assert.deepEqual(T.restoreRun(saved, 530_000), { status: 'paused', anchorMs: null, accumulatedMs: 50_000 });
  assert.equal(T.restoreRun(saved, 100).accumulatedMs, 20_000, 'hora atrasada: nunca resta');
  const paused = T.saveRun(T.pause(T.start(0), 7000), 99_000, 1);
  assert.equal(T.restoreRun(paused, 999_999).accumulatedMs, 7000);
});

test('técnica: asocia cada ejercicio de los programas y ante la duda no inventa', async () => {
  const { findExercise } = await import('../src/domain/technique');
  const { TIMER_PRESETS } = await import('../src/data/seed');
  const id = (n: string) => findExercise(n, EXERCISES)?.id;
  assert.equal(id('JAB-CROSS'), 'bx-jabcross');
  assert.equal(id('SENTADILLAS'), 'fz-sentadilla-goblet');
  assert.equal(id('SWING KETTLEBELL'), 'fn-kb-swing');
  assert.equal(id('jab'), 'bx-jab');
  for (const p of TIMER_PRESETS) for (const x of p.exercises) assert.ok(id(x), x);
  for (const e of EXERCISES) assert.equal(id(e.name.toUpperCase()), e.id, e.name);
  assert.equal(id('CURL CON'), undefined);
  assert.equal(id('ALGO RARO'), undefined);
  assert.equal(id(''), undefined);
});

test('LIVE TRAINING: 20.000 acciones de video al azar no mueven ni un milisegundo del cronómetro', async () => {
  const { dockReducer, DOCK_CLOSED } = await import('../src/domain/technique');
  const { readFileSync, readdirSync } = await import('node:fs');
  const phases = T.buildPhases(cfg);
  const run = Object.freeze(T.start(0));
  let dock = DOCK_CLOSED;
  const acts = [{ type: 'open' }, { type: 'open', tab: 'next' }, { type: 'minimize' }, { type: 'close' }, { type: 'tab', tab: 'next' }, { type: 'tab', tab: 'current' }] as const;
  let seed = 7;
  const total = T.totalDurationMs(phases);
  for (let i = 0; i < 20_000; i++) {
    seed = (seed * 48271) % 2147483647;
    const now = Math.floor((i * total) / 20_000);
    const before = T.snapshot(phases, run, now, cfg.cycles);
    dock = dockReducer(dock, acts[seed % acts.length]);
    assert.deepEqual(T.snapshot(phases, run, now, cfg.cycles), before);
    assert.equal(before.totalElapsedMs, now);
  }
  // Barrera de arquitectura: el código del video no puede importar el cronómetro, ni el cronómetro el video.
  const files = [...readdirSync('src/components/live').map((f) => `src/components/live/${f}`), 'src/domain/technique.ts'];
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /from '.*(timerEngine|useIntervalTimer|clock)'/, f);
  for (const f of ['src/domain/timerEngine.ts', 'src/hooks/useIntervalTimer.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), /technique|video|components\/live/i, f);
  assert.doesNotMatch(readFileSync('src/hooks/useIntervalTimer.ts', 'utf8').replace(/saveRun\(run, monotonicNow\(\), Date\.now\(\)\)|restoreRun\(saved\.saved, Date\.now\(\)\)/g, ''), /Date\.now/);
});

test('videos oficiales: estándar 1080p vertical, MP4 y criterios completos', async () => {
  const { checkVideo, missingCriteria, officialVideo, VIDEO_CRITERIA } = await import('../src/domain/videos');
  const ok = { width: 1080, height: 1920, durationSec: 40, sizeBytes: 8e6, mimeType: 'video/mp4' };
  assert.deepEqual(checkVideo(ok), { errors: [], warnings: [] });
  assert.equal(checkVideo({ ...ok, width: 1920, height: 1080 }).errors.length, 1);
  assert.equal(checkVideo({ ...ok, width: 720, height: 1280 }).errors.length, 1);
  assert.equal(checkVideo({ ...ok, mimeType: 'video/quicktime' }).errors.length, 1);
  assert.equal(checkVideo({ ...ok, sizeBytes: 60e6 }).errors.length, 1);
  assert.equal(checkVideo({ ...ok, durationSec: 90 }).warnings.length, 1);
  assert.equal(missingCriteria({}).length, VIDEO_CRITERIA.length);
  const v = { id: '1', exerciseId: 'a', status: 'aprobado' } as never;
  assert.equal(officialVideo([v], 'a'), undefined);
});

test('Instagram: acepta usuario, @usuario o enlace, y rechaza lo demás', async () => {
  const { parseInstagram } = await import('../src/domain/instagram');
  for (const x of ['@Farrach.Fit', 'farrach.fit', 'https://www.instagram.com/farrach.fit/?hl=es', 'instagram.com/farrach.fit']) assert.equal(parseInstagram(x), 'farrach.fit');
  for (const x of ['', 'a b', 'javascript:alert(1)', 'https://otro.com/x', '.mal', 'a..b', 'ñandú']) assert.equal(parseInstagram(x), null, x);
});

test('videos: al convertir nunca baja de 1080 × 1920 ni amplía', async () => {
  const { targetHeight } = await import('../src/domain/videos');
  for (const [w, h, want] of [[1080, 1920, 1920], [2160, 3840, 1920], [1080, 2400, 2400], [1440, 1920, 1920], [1440, 3200, 2400]]) {
    const got = targetHeight(w, h); assert.equal(got, want);
    assert.ok(got >= 1920 && (w * got) / h >= 1079.5 && got <= h);
  }
});

test('nombre de usuario: formato', () => {
  assert.equal(cleanUsername(' @Ana.Rojas '), 'ana.rojas');
  for (const ok of ['ana123', 'ana.rojas7', 'j_2']) assert.ok(isUsername(ok, true), ok);
  for (const bad of ['ab', 'ana', 'ana.rojas', '123', 'con espacio', 'niño', 'x'.repeat(21)]) assert.ok(!isUsername(bad, true), bad);
  assert.ok(isUsername('ana.rojas', false), 'Android no exige número');
});

test('fisioterapia: las señales de alarma mandan a emergencias o al médico', () => {
  assert.equal(advice({ level: 2, flags: [RED_FLAGS[0]] }), 'urgente');
  assert.equal(advice({ level: 2, flags: [RED_FLAGS[2]] }), 'medico');
  assert.equal(advice({ level: 9, flags: [] }), 'medico');
  assert.equal(advice({ level: 4, flags: [] }), 'normal');
  assert.match(intakeText({ zone: 'Hombro', since: 'Hoy', level: 4, flags: [], note: '' }), /Zona: Hombro\nDesde: hoy\nDolor: 4 de 10\nSeñales de alarma: ninguna$/);
});

test('calendario: semanas completas de lunes a domingo', () => {
  const g = monthGrid(2027, 1); // febrero de 2027 empieza lunes y tiene 28 días
  assert.equal(g.length, 28); assert.equal(g[0]!.getDate(), 1);
  const e = monthGrid(2027, 0); // enero de 2027 empieza viernes
  assert.equal(e.findIndex(Boolean), 4); assert.equal(e.length % 7, 0);
});

test('racha: descansar hasta 2 días no la rompe, 3 sí', () => {
  const at = (d: string) => `${d}T18:00:00.000Z`;
  const now = Date.parse('2026-12-26T18:00:00Z');
  const s = streak(['2026-12-19', '2026-12-20', '2026-12-23', '2026-12-25'].map(at), now);
  assert.deepEqual([s.days, s.best, s.today, s.deadline], [4, 4, false, '2026-12-28']);
  assert.deepEqual(s.milestones, [{ days: 3, at: at('2026-12-23') }]);
  const broken = streak(['2026-12-15', '2026-12-16', '2026-12-20'].map(at), now);
  assert.deepEqual([broken.days, broken.best, broken.deadline], [0, 2, '']);
  // dos entrenamientos el mismo día cuentan una vez; el día es el de Costa Rica (01:00 UTC = 19:00 del día anterior)
  const cr = streak(['2026-12-26T01:00:00.000Z', '2026-12-25T15:00:00.000Z'], now);
  assert.deepEqual([cr.days, cr.today, cr.deadline], [1, false, '2026-12-28']);
  assert.equal(streak([at('2026-12-23')], Date.parse('2026-12-27T05:59:00Z')).days, 1); // último día, 23:59
  assert.equal(streak([at('2026-12-23')], Date.parse('2026-12-27T06:01:00Z')).days, 0);
  assert.equal(streak([], now).days, 0);
});

test('racha: cuentan los entrenamientos completados y las sesiones con asistencia', () => {
  assert.deepEqual(trainingDates(
    [{ date: 'a', completed: true }, { date: 'b', completed: false }],
    [{ sessionId: 's1', status: 'asistio' }, { sessionId: 's2', status: 'no_asistio' }, { sessionId: 'borrada', status: 'asistio' }],
    [{ id: 's1', startsAt: 'c' }, { id: 's2', startsAt: 'd' }]), ['a', 'c']);
});

test('avisos del cliente: solo lo suyo y sin contenido de fisioterapia', () => {
  const n = buildClientNotices({
    userId: 'ana', routines: [], posts: [{ id: 'x', title: 'Borrador', published: false, createdAt: '2026-12-26' }],
    messages: [{ id: '1', fromId: 'coach', toId: 'ana', body: 'Hola', createdAt: '2026-12-25', readBy: [] }, { id: '2', fromId: 'ana', toId: 'coach', body: 'x', createdAt: '2026-12-26', readBy: [] }, { id: '3', fromId: 'coach', toId: 'luis', body: 'x', createdAt: '2026-12-26', readBy: [] }],
    payments: [{ id: 'p', clientId: 'ana', amountCRC: 2500, status: 'confirmado', confirmedAt: '2026-12-24' }, { id: 'q', clientId: 'ana', amountCRC: 2500, status: 'registrado' }],
    physio: [{ id: 'f', sender: 'physio', clientId: 'ana', at: '2026-12-26', read: false }, { id: 'g', sender: 'client', clientId: 'ana', at: '2026-12-26', read: false }],
  });
  assert.deepEqual(n.map((x) => x.id), ['fis-f', 'men-1', 'pag-p']);
  assert.deepEqual(buildPhysioNotices([{ id: 'g', sender: 'client', clientId: 'ana', at: '2026-12-26', read: false }]).map((x) => x.href), ['/fisio/ana']);
});

test('cuenta web solo con usuario: el correo interno y el nombre de relleno no se muestran', () => {
  assert.equal(shownEmail(internalEmail('ana123')), ''); assert.equal(shownEmail('ana@correo.cr'), 'ana@correo.cr');
  assert.equal(shownName(internalName('ana123')), 'ana123'); assert.equal(shownName('ana.7 C.'), 'ana.7');
  for (const real of ['Ana Rojas', 'Ana Cliente', 'Ana C.', 'Cliente eliminado']) assert.equal(shownName(real), real);
});

test('los avisos del entrenador muestran el usuario, no el nombre de relleno', async () => {
  const { buildNotices } = await import('../src/domain/notices');
  const at = '2026-12-29T00:00:00.000Z', n = internalName('ana123');
  const all = buildNotices({ users: [{ id: 'u', name: n }], enrollments: [{ id: 'e', fullName: n, createdAt: at, feeCRC: 2500 }],
    claims: [{ id: 'c', userId: 'u', kind: 'inscripcion', photo: '', createdAt: at }],
    payments: [{ id: 'p', payerName: n, concept: 'inscripcion', amountCRC: 2500, provider: 'tilopay', status: 'confirmado', confirmedAt: at }] });
  assert.equal(all.length, 3);
  for (const x of all) assert.match(x.body, /^ana123 (se suscribió|dice|pagó)/);
});

test('pareja: ocupa 2 plazas en grupo, 1 en personal, y el ranking muestra los dos usuarios', async () => {
  const { canBook, seatsLeft } = await import('../src/domain/rules');
  const { shortName } = await import('../src/domain/ranking');
  const s = { id: 's', modality: 'grupo', capacity: 6, startsAt: '2030-01-01T00:00:00Z', cancelled: false } as never;
  const duo = { id: 'd', role: 'client', status: 'active', username: 'ana123', partnerUsername: 'luis45' } as never;
  const bk = (n: number) => [{ id: 'b', sessionId: 's', clientId: 'x', status: 'reservada', createdAt: '', seats: 2 }, ...Array.from({ length: n }, (_, i) => ({ id: `${i}`, sessionId: 's', clientId: `${i}`, status: 'reservada', createdAt: '' }))] as never;
  assert.equal(seatsLeft(s, bk(2)), 2); assert.ok(canBook(s, duo, bk(2), 0).ok);
  assert.ok(!canBook(s, duo, bk(3), 0).ok, 'con 1 plaza no caben 2');
  assert.equal(shortName('ana123 y luis45'), 'ana123 y luis45'); assert.equal(shortName('Ana Rojas'), 'Ana R.');
});

test('rutinas listas: ejercicios del catálogo, sin repetir, y nivel según la condición física', async () => {
  const { guidedId, guidedRoutine, LEVELS, levelFrom, THEMES } = await import('../src/data/guided');
  const { EXERCISES } = await import('../src/data/seed');
  const byId = new Map(EXERCISES.map((e) => [e.id, e]));
  for (const t of THEMES) for (const l of LEVELS) {
    const r = guidedRoutine(guidedId(t.id, l), EXERCISES)!;
    assert.equal(r.items.length, 6, r.id); assert.equal(new Set(r.items.map((i) => i.exerciseId)).size, 6, r.id);
    for (const i of r.items) { const e = byId.get(i.exerciseId); assert.ok(e, i.exerciseId); if (l === 'inicial') assert.equal(e.level, 'inicial', `${r.id} ${e.id}`); assert.notEqual(e.level, 'avanzado'); }
  }
  assert.equal(guidedRoutine('guia-boxeo-inicial', [{ id: 'bx-jab' }]), undefined); assert.equal(guidedRoutine('otra', EXERCISES), undefined);
  assert.equal(levelFrom(undefined), 'inicial'); assert.equal(levelFrom('Intermedia'), 'intermedio'); assert.equal(levelFrom('Avanzado'), 'avanzado');
  assert.equal(levelFrom('ana123: Avanzado · luis45: Principiante'), 'inicial'); assert.equal(levelFrom('ana123: Avanzado · luis45: Intermedio'), 'intermedio');
});
