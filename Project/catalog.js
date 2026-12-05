/* Catálogo fijo de assets. Vive dentro de la app y NO viaja en la URL:
   la historia solo guarda los ids (bg, ch, ex, props).
   Imágenes: assets/characters/<personaje>_<expresion>.webp (cabeza),
             assets/characters/<personaje>_body.webp (cuerpo completo),
             assets/backgrounds/<id>.webp
   Si agregas imágenes, corre: python tools/build_assets.py */
window.CATALOG = {
  characters: [
    { id: 'mia', name: 'Mia', expressions: ['neutral', 'happy', 'surprised', 'angry'] },
    { id: 'leo', name: 'Leo', expressions: ['neutral', 'happy', 'surprised', 'angry'] },
    { id: 'max', name: 'Max', expressions: ['neutral', 'happy', 'surprised', 'angry'] }
  ],
  expressionNames: { neutral: 'Neutral', happy: 'Feliz', surprised: 'Sorprendido', angry: 'Molesto' },
  backgrounds: [
    { id: 'bg_entrance', name: 'Entrada' },
    { id: 'bg_building', name: 'Edificio' },
    { id: 'bg_campus', name: 'Jardines' }
  ],
  props: [
    { id: 'prop_backpack', name: 'Mochila', icon: '🎒' },
    { id: 'prop_book', name: 'Libro', icon: '📖' },
    { id: 'prop_phone', name: 'Celular', icon: '📱' },
    { id: 'prop_ball', name: 'Balón', icon: '⚽' }
  ]
};
