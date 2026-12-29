# Vendedor sombra

Mapa por zona: clientes activos de Paraguay Trading, colegios y talleres cercanos.
**Este repositorio no contiene datos de clientes. No subir planillas acá.**

## Puesta en marcha
1. Subir `BASE_APP_VENDEDOR.xlsx` a Google Drive, abrirlo y usar Archivo > Guardar como Hojas de cálculo de Google. No compartirla.
2. En esa hoja: Extensiones > Apps Script. Pegar `apps-script/Code.gs` y guardar.
3. Elegir la función `generarClaves`, Ejecutar y autorizar. Las claves quedan en la pestaña Usuarios.
4. Implementar > Nueva implementación > Aplicación web. Ejecutar como: yo. Acceso: cualquier persona.
5. Copiar la URL que termina en `/exec` y pegarla en `config.js`.
6. En GitHub: Settings > Pages > Deploy from a branch > main > / (root).

## Actualizar el código del servidor
Extensiones > Apps Script, reemplazar todo por `apps-script/Code.gs`, guardar y luego
Implementar > Administrar implementaciones > lápiz > Versión: Nueva versión > Implementar (la URL no cambia).

## Uso diario
- Las marcas de "visitado" y "alta" quedan en la pestaña `Visitas`.
- La zona se habilita sola según la pestaña `Plan`.
- Para forzar una zona (por ejemplo, para probar antes de enero), escribirla en `zona_manual`.
- Para dar de baja a alguien, poner `NO` en `activo`.
