/**
 * Firma las compilaciones "release" con la clave propia de FARRACH PERFORMANCE, nunca con la clave de
 * depuración pública de Android (con esa, cualquiera podría crear una "actualización" falsa de la app).
 *
 * La clave NO está en el repositorio. Se indica al compilar con variables de entorno:
 *   FARRACH_KEYSTORE=/ruta/farrach-release.keystore
 *   FARRACH_KEYSTORE_PASSWORD=…   FARRACH_KEY_ALIAS=farrach   (FARRACH_KEY_PASSWORD opcional, por defecto la misma)
 * Sin esas variables, el APK release sale SIN firmar (no se puede instalar): nunca con la clave pública.
 * Con EAS Build no hace falta: EAS firma con la clave que guardas en tu cuenta de Expo.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const BLOCK = `
        release {
            def ks = System.getenv('FARRACH_KEYSTORE')
            if (ks) {
                storeFile file(ks)
                storePassword System.getenv('FARRACH_KEYSTORE_PASSWORD')
                keyAlias System.getenv('FARRACH_KEY_ALIAS') ?: 'farrach'
                keyPassword System.getenv('FARRACH_KEY_PASSWORD') ?: System.getenv('FARRACH_KEYSTORE_PASSWORD')
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes("System.getenv('FARRACH_KEYSTORE')")) return cfg;
    // 1) Añade la configuración de firma "release" junto a la de depuración.
    g = g.replace(/signingConfigs\s*\{\s*\n(\s*)debug\s*\{[\s\S]*?\n\1\}/, (m) => m + BLOCK);
    // 2) El tipo "release" usa esa firma. Sin clave queda SIN firmar (no se puede instalar): nunca con la pública.
    g = g.replace(/(release\s*\{[^{}]*?)signingConfig\s+signingConfigs\.debug/, (m, pre) =>
      `${pre}signingConfig System.getenv('FARRACH_KEYSTORE') ? signingConfigs.release : null`);
    if (!g.includes('signingConfigs.release')) throw new Error('withReleaseSigning: no se pudo modificar build.gradle');
    cfg.modResults.contents = g;
    return cfg;
  });
};
