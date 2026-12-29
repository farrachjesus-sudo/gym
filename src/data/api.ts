/**
 * Única puerta de lectura y escritura de la app. Elige el modo de datos al compilar:
 *  - EN LÍNEA (remote.ts): si hay EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY. Cada cliente en su teléfono.
 *  - LOCAL (local.ts): si no. Todo se guarda en este teléfono.
 * Las pantallas no saben cuál se usa: ambos módulos exponen las mismas funciones.
 */
import { BACKEND_ENABLED } from './backend';
import * as local from './local';
import * as remote from './remote';

type Impl = Omit<typeof local, 'mode'>;
const impl: Impl = BACKEND_ENABLED ? remote : local;

/** 'remote' cuando la app está conectada al servidor; 'local' cuando guarda todo en este teléfono. */
export const MODE: 'local' | 'remote' = BACKEND_ENABLED ? 'remote' : 'local';

export const {
  socialProviders, startSocial, finishSocial, hasPassword, completeAccount, physioName, physioPings, physioChat, physioThreads, physioSend, physioMarkRead, physioDeleteChat, createPhysioInvite, removePhysio, registerPhysio,
  approveExerciseVideo, deleteExerciseVideo, exerciseVideoUrl, setExerciseVideoLive, setInstagram, uploadExerciseVideo,
  activateAccount, addCatalogExercises, addMeasurement, cardGatewayEnabled, adminBook, adminDeleteClient, adminRegisterClient, bookSession, cancelBooking, cancelSession, changePassword, confirmEnrollment, confirmPayment, deleteExercise, deleteMyAccount, deletePost, deletePrice, deleteRoutine, deleteTimerPreset, getMusicSettings, getPaymentInfo, paypalStatus, grantFreeEnrollment, hasAdmin, init, login, logout, markRead, monthlyPodium, myMonthlyRank, newActivationCode, onSessionEnded, recordPayment, redeemResetCode, refresh, registerAccount, reportPayment, uploadReceipt, receiptUrl, setMonthlyFee, confirmMonth, rejectClaim, resetClientPassword, resolveMusicSource, restoreSession, saveWorkoutLog, sendMessage, setAttendance, setClientStatus, setEnrollmentStatus, setMusicSettings, setPaymentInfo, setPreferences, setupAdmin, signupExtras, startCardPayment, startPaypalPayment, submitEnrollment, updateClient, uploadMusicFile, upsertExercise, upsertPost, upsertPrice, upsertRoutine, upsertSession, upsertTimerPreset, voidPayment,
} = impl;

export {
  AppError, canSeeMessage, enrollmentConfirmationText, errorMessage, getPreferences, newId, scoped,
  type AudioPick, type PhotoPick, type VideoPick, type EnrollmentForm, type MyRank, type PodiumRow, type RegisterInput, type SocialProvider, type PhysioMessage, type PhysioThread, type IssuedSecret, type PaymentInput, type SecretKind, type SetupInput,
} from './common';
