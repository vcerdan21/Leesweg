# Leesweg

App web para aprender neerlandés leyendo: textos e historias graduados por nivel (MCER), con traducción
al español y al inglés de cada frase, de cada palabra en su contexto y de lo que selecciones con el dedo.
Funciona sin servidor y sin claves de API: todo el contenido (textos y traducciones) va dentro del repo.
No tiene sonido: es solo para leer.
**Funciona sin conexión** y se puede **instalar en el móvil** (menú del navegador › Añadir a pantalla de inicio).

**App:** https://vcerdan21.github.io/Leesweg/

## Qué hace

- **Lector:** toca una palabra para ver su traducción en ese contexto, su forma base, de/het y plural.
  Mantén el dedo y arrastra para traducir varias palabras o una frase.
- **Palabras clave** antes de leer (tócala para guardarla en el repaso; vuelve a tocarla para quitarla)
  y **preguntas de verdadero o falso** al final.
- **Palabras:** lo que guardas se repasa con repetición espaciada, siempre con la frase del texto.
- **Añadir un texto:** se pueden abrir textos nuevos desde un archivo `.leesweg.json` (quedan en ese dispositivo).
- **Sin conexión:** la primera vez que se abre con internet guarda en el móvil una copia de la app y de los textos.
  Con conexión carga siempre la última versión. En Progreso › Ajustes se ve si la copia está lista.
- El progreso se guarda solo en tu navegador (no se sube a ningún sitio). En Ajustes hay copia de seguridad.

## Estructura

```
index.html            interfaz y estilos
sw.js                 copia sin conexión (app y textos)
manifest.webmanifest  datos para instalar la app; iconos en icons/
js/app.js             lógica de la app
data/historias.js     textos: frases con traducción ES/EN, bloques, palabras clave, preguntas
                      y el diccionario propio de cada texto (significado en ese contexto, forma base, de/het, plural)
data/diccionario.js   diccionario general de respaldo (palabra|español|inglés|forma base|español base|inglés base)
tools/leesweg.py      comprobar textos, crear archivos .leesweg.json e integrarlos
```

## Añadir un texto

Los textos nuevos los prepara Claude: escribe o traduce el texto, lo comprueba y crea `<id>.leesweg.json`. Ese archivo se puede abrir directamente en la app (**Leer › Añadir un texto**)
o meterse de forma fija en el repo:

```bash
python3 tools/leesweg.py integrar texto.leesweg.json .   # añade o sustituye el texto
python3 tools/leesweg.py comprobar-app .                  # todo debe salir OK
```

Para crear un texto a mano: `python3 tools/leesweg.py --help` (necesita `node`).
Los archivos antiguos que traían audio se siguen pudiendo abrir: el audio se ignora.

## Probar en local

Sirve la carpeta con `python3 -m http.server` y abre `http://localhost:8000`.
