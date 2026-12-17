# Pagos · colón costarricense (CRC)

## Precios

- **Inscripción: ₡2.000** (`ENROLLMENT_FEE_CRC` en `src/domain/money.ts`). Es el único precio fijado por la marca.
- Los precios de sesiones, paquetes y planes los define el administrador en **Panel → Precios**. La app
  no trae ninguno predefinido.
- Los importes se guardan como **enteros en colones** y se muestran como `₡2.000`.

## Flujo actual (manual)

```
Cliente envía solicitud ──► SOLICITADA
Admin acepta ────────────► PENDIENTE DE PAGO
Admin registra pago ─────► pago "Por confirmar"  (todavía NO cuenta)
Admin confirma pago ─────► pago "Confirmado"  ──► si cubre ₡2.000: PAGADA
Admin activa cuenta ─────► CONFIRMADA (se crea la cuenta y la contraseña temporal)
```

- Cada pago guarda: importe, fecha, método (SINPE Móvil, efectivo, transferencia, tarjeta), referencia o
  comprobante, notas, quién lo registró y quién lo confirmó.
- **Nada del lado del cliente puede marcar una inscripción como pagada.** Lo comprueba
  `checkEnrollmentTransition` en `src/domain/rules.ts` (con pruebas en `tests/domain.test.ts`).
- Los pagos anulados dejan de contar, pero se conservan en el historial.
- **Emitir confirmación:** en una inscripción confirmada, el botón comparte un texto con el código
  `FP-AAAA-XXXXXX`, la modalidad, el importe y las fechas.

## Futuras pasarelas de pago

El modelo `Payment` tiene un campo `provider` (`'manual'` hoy). Para integrar un proveedor:

1. **Verificar los requisitos antes de elegir**: que opere en Costa Rica y liquide en colones, sus
   comisiones, los requisitos de afiliación (persona física o jurídica, cuenta bancaria, facturación
   electrónica ante Hacienda) y su compatibilidad con apps móviles. No se ha elegido ni verificado ningún proveedor.
2. **El cobro se confirma en el servidor, nunca en el teléfono.** El proveedor notifica el resultado a un
   *webhook* (por ejemplo, una Edge Function de Supabase) que verifica la firma y crea el pago como
   `confirmado` con `provider = '<nombre>'`.
3. **La app nunca maneja números de tarjeta.** Se usa la página o el SDK del proveedor.
4. **Google Play:** las sesiones de entrenamiento presencial son servicios físicos, por lo que en general
   no requieren el sistema de facturación de Google Play. Confirma la política vigente antes de publicar.
