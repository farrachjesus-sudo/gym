# Fotografías

La app **no incluye fotografías de terceros**. Mientras una ranura esté vacía se muestra el arte vectorial de la marca.

## Ranuras (`src/theme/photos.ts`)

| Ranura | Dónde aparece | Sugerencia |
|---|---|---|
| `hero` | Bienvenida e inicio del cliente | Entrenador con manoplas, luz lateral dorada |
| `boxeo` | Biblioteca de boxeo, ejercicios | Saco, vendas, guantes |
| `fuerza` | Biblioteca de fuerza | Barra, discos, mancuernas |
| `preparacion` | Preparación física | Cuerda, escalera de agilidad |
| `funcional` | Funcional | Kettlebell, circuito |
| `enrollment` | Pantalla de inscripción (₡2.000) | Detalle de guantes o de vendaje |
| `coach` | Reservada para "Mi entrenador" | Retrato del entrenador |

## Cómo añadirlas

1. Guarda la imagen aquí (JPG, 1600 px de ancho, menos de 400 KB).
2. En `src/theme/photos.ts`: `hero: require('../../assets/images/hero.jpg'),`
3. La app aplica un degradado negro encima para mantener la estética cinematográfica y la legibilidad.

## Licencias

- **Lo mejor: sesión fotográfica propia** en el gimnasio, con autorización firmada (cesión de imagen) de
  cada persona que aparezca.
- Bancos de imágenes: comprueba que la licencia permita el uso comercial en apps y en tiendas de
  aplicaciones, y guarda el comprobante de la licencia.
- No uses fotos de deportistas, películas o marcas reconocibles sin autorización.
