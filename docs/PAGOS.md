# Pagos · colón costarricense (CRC)

## Precios

- **Inscripción: ₡2.500** (`ENROLLMENT_FEE_CRC` en `src/domain/money.ts`). Es el único precio fijado por la marca.
- Los precios de sesiones, paquetes y planes los define el administrador en **Panel → Precios**. La app
  no trae ninguno predefinido.
- Los importes se guardan como **enteros en colones** y se muestran como `₡2.500`.

## Cobro por SINPE Móvil

Al enviar su solicitud, el cliente ve el monto (₡2.500), el **SINPE Móvil 7192-2679** (+506 7192 2679,
`BRAND.sinpePhone` en `src/theme/index.ts`) y su **referencia** (`FP-XXXXXX`) para la descripción del pago,
cada uno con un botón **Copiar**, y los pasos para pagar desde la app del banco. No se envía nada por WhatsApp:
en tu panel, la solicitud muestra la misma **Referencia de pago**, así sabes de quién es cada depósito. Cuando
lo ves en tu banco, **registras y confirmas** el pago (método SINPE Móvil). Solo entonces la inscripción pasa
a *pagada*. Para cambiar el número hay que cambiar `BRAND.sinpePhone` y volver a compilar las apps.

## Cobro con tarjeta (opcional)

El cliente paga con tarjeta en la **página segura de tu proveedor de pagos**. La app nunca ve, recibe ni
guarda números de tarjeta: solo abre el enlace.

1. En tu proveedor de pagos creas un **enlace de pago** por ₡2.500 (concepto: inscripción FARRACH PERFORMANCE).
2. En **Panel → Precios · Pagos** pegas ese enlace (debe empezar con `https://`) y pulsas **Guardar enlace de
   pago**. Con **Probar el enlace** compruebas que abre la página correcta.
3. Cuando un cliente envía su solicitud, la app le muestra el monto (₡2.500), su **referencia**
   (`FP-XXXXXX`, para escribir en la nota o descripción del pago), el botón **Pagar con tarjeta** y el nombre
   del sitio donde va a pagar. Cada dato tiene un botón **Copiar**.
4. En la solicitud, en tu panel, ves la misma **Referencia de pago**: así sabes de quién es cada cobro.
5. Cuando ves el cobro en tu proveedor, **registras y confirmas** el pago (método Tarjeta, número de
   transacción o autorización). Solo entonces la inscripción pasa a *pagada*.

El cliente **no** puede marcar nada como pagado: pagar con tarjeta y enviar el comprobante no cambia el estado.
En modo en línea, el enlace lo puede leer cualquiera (el cliente aún no tiene cuenta al pagar), pero solo el
administrador puede cambiarlo, y la base de datos solo acepta enlaces `https://`; un cliente no puede
desviar los pagos a otra página (`supabase/migrations/20261218000000_pago_con_tarjeta.sql`, con prueba en
`tests/backend`).

Si no configuras el enlace, el cliente ve que el pago con tarjeta se habilitará pronto y guarda su referencia.

### Qué necesitas para cobrar con tarjeta

Una **cuenta de comercio a tu nombre** con un proveedor que opere en Costa Rica y ofrezca **enlaces de pago**
(por ejemplo, algunos bancos, como el Banco de Costa Rica, anuncian enlaces de pago y cobros con QR para
comercios). Antes de elegir, verifica directamente con cada proveedor:

- que liquide en colones a tu cuenta bancaria y sus **comisiones** por transacción;
- los requisitos de afiliación (persona física o jurídica, cédula, cuenta bancaria, inscripción y
  **facturación electrónica** ante Hacienda);
- que el enlace sirva desde el teléfono y cuánto tiempo sigue activo.

La app no ha elegido ni verificado ningún proveedor. Stripe, por ejemplo, no admite cuentas de Costa Rica
según la información consultada.

## Inscripción gratuita (cortesía)

En la solicitud de un cliente, el botón **Inscripción gratuita (cortesía)** lo inscribe sin cobrar los ₡2.500
y genera en ese momento su código de activación. Solo el administrador puede hacerlo (función
`grant_free_enrollment` en el servidor) y queda registrado como cortesía, con la fecha y quién la dio. La
confirmación de inscripción dice «Inscripción: gratuita (cortesía)».

## Flujo de la inscripción

```
Cliente envía solicitud ──► SOLICITADA
Admin acepta ────────────► PENDIENTE DE PAGO
Admin registra pago ─────► pago "Por confirmar"  (todavía NO cuenta)
Admin confirma pago ─────► pago "Confirmado"  ──► si cubre ₡2.500: PAGADA
Admin activa cuenta ─────► CONFIRMADA (código de activación en línea · contraseña temporal en modo local)
```

- Cada pago guarda: importe, fecha, método (tarjeta, efectivo, transferencia, SINPE Móvil), referencia o
  comprobante, notas, quién lo registró y quién lo confirmó.
- **Nada del lado del cliente puede marcar una inscripción como pagada.** Lo comprueba
  `checkEnrollmentTransition` en `src/domain/rules.ts` (con pruebas en `tests/domain.test.ts`).
- Los pagos anulados dejan de contar, pero se conservan en el historial.
- **Emitir confirmación:** en una inscripción confirmada, el botón comparte un texto con el código
  `FP-AAAA-XXXXXX`, la modalidad, el importe y las fechas.

## Futuras pasarelas de pago

El modelo `Payment` tiene un campo `provider` (`'manual'` hoy). Hoy el cobro con tarjeta se confirma a mano.
Para que se confirme solo con el proveedor elegido:

1. **Verificar los requisitos antes de elegir**: que opere en Costa Rica y liquide en colones, sus
   comisiones, los requisitos de afiliación (persona física o jurídica, cuenta bancaria, facturación
   electrónica ante Hacienda) y su compatibilidad con apps móviles. No se ha elegido ni verificado ningún proveedor.
2. **El cobro se confirma en el servidor, nunca en el teléfono.** El proveedor notifica el resultado a un
   *webhook* (por ejemplo, una Edge Function de Supabase) que verifica la firma y crea el pago como
   `confirmado` con `provider = '<nombre>'`.
3. **La app nunca maneja números de tarjeta.** Se usa la página o el SDK del proveedor.
4. **Google Play:** las sesiones de entrenamiento presencial son servicios físicos, por lo que en general
   no requieren el sistema de facturación de Google Play. Confirma la política vigente antes de publicar.
