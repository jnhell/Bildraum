# libheif-js 1.23.7 (unmodified npm distribution)

Separate replaceable library, only loaded locally by the HEIC worker on
browsers without a native HEIC decoder. No photos leave the device.

- Package: https://registry.npmjs.org/libheif-js/-/libheif-js-1.23.7.tgz
- Package integrity: sha512-jX25Uc3WYfIG3w3FJAMOIsW+H1mbnjcTA9S0E+a272o4WKQNgUBXMhWpPFijvwzHU2D0nKVuNx0zJY4qYk0dwg==
- Exact wrapper source and build scripts: https://github.com/catdad-experiments/libheif-js/tree/58e826020e6d52021d9351427a4c037cbc554212
- Corresponding Emscripten build source: https://github.com/catdad-experiments/libheif-emscripten/tree/v1.23.7
- Upstream source: https://github.com/strukturag/libheif and https://github.com/strukturag/libde265
- License texts: LICENSE-libheif.txt and LICENSE-libheif-js.txt (included verbatim from the package).

The separately hosted JS and WASM may be replaced with compatible modified
versions without modifying Bildraum. The worker communicates through the
public decoder interface. Original images and their metadata are not modified.
