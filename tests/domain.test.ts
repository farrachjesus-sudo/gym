import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/domain/timerEngine';
import * as R from '../src/domain/rules';
import { formatCRC, parseCRC, ENROLLMENT_FEE_CRC } from '../src/domain/money';
import type { Booking, Enrollment, Payment, TrainingSession, User } from '../src/domain/models';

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
  assert.equal(formatCRC(ENROLLMENT_FEE_CRC), '₡2.000');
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
  relevantInfo: '', consentGiven: true, feeCRC: 2000, status: 'pendiente_pago', createdAt: '', updatedAt: '',
};
const pay = (status: Payment['status'], amount = 2000): Payment => ({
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

test('videos: enlaces de YouTube, archivos y otros', async () => {
  const { parseVideoLink } = await import('../src/domain/video');
  for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ', 'https://youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/watch?feature=x&v=dQw4w9WgXcQ']) {
    const v = parseVideoLink(u);
    assert.equal(v.kind, 'youtube', u);
    assert.equal(v.kind === 'youtube' && v.id, 'dQw4w9WgXcQ');
  }
  assert.equal(parseVideoLink('https://cdn.ejemplo.cr/jab.mp4').kind, 'file');
  assert.equal(parseVideoLink('https://cdn.ejemplo.cr/jab.MOV?token=1').kind, 'file');
  assert.equal(parseVideoLink('https://drive.google.com/file/d/abc/view').kind, 'other');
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
