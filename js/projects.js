/*
 * Усі дрони сайту. Щоб додати новий — скопіюй блок { ... } і заповни.
 *
 *   model   шлях до STL, напр. 'models/trass.stl'. null = показуємо тимчасову фігуру (placeholder: 'vtol' | 'quad')
 *   rotate  поворот моделі в градусах [x, y, z]; [-90, 0, 0] підходить для CAD, де вгору дивиться вісь Z
 *   finish  як блищить кожен колір зі STL: 'r,g,b' (0–31) → [метал, шорсткість, лак, світіння]
 *   props   гвинти у координатах STL: центр, радіус, напрям тяги;
 *           replace прибирає з файла бруски-заглушки, motor домальовує мотор заданої довжини
 *   lights  навігаційні вогні у координатах STL
 *   secret  true = замість моделі хмара точок, характеристики закриті
 *   calc    true = рядок «Усі аеродинамічні розрахунки виконав я сам»
 *   specs   [назва, значення]; null показується як «—», 'restricted' як RESTRICTED, 'secret' як закритий рядок
 */
window.PROJECTS = [
  {
    id: 'trass',
    code: 'UAV-01',
    name: { uk: 'Trass', en: 'Trass' },
    type: { uk: 'Літак вертикального зльоту', en: 'Vertical take-off aeroplane' },
    model: 'models/trass.stl',
    rotate: [-90, 0, 180],
    finish: {
      '29,29,29': [0, 0.4, 0.7, 0],
      '28,28,28': [0, 0.4, 0.7, 0],
      '24,26,29': [0, 0.36, 0.7, 0],
      '14,19,25': [0.05, 0.34, 0.8, 0],
      '10,14,20': [0.1, 0.36, 0.7, 0],
      '3,3,3': [0.1, 0.32, 0.9, 0],        // карбонові труби
      '21,21,22': [0.95, 0.26, 0, 0],      // мотори
      '24,24,24': [0.9, 0.3, 0, 0],
      '7,7,7': [0.3, 0.12, 1, 0],
      '9,20,12': [0, 0.6, 0.1, 0],
      '29,19,7': [0, 0.6, 0.1, 0],
      '25,21,14': [0, 0.62, 0.1, 0]
    },
    props: [
      { at: [90, 160.8, 111.5], r: 114, dir: 1, replace: true },
      { at: [90, -160.8, 111.5], r: 114, dir: -1, replace: true },
      { at: [415, 0, 103.5], r: 114, dir: 1, replace: true }
    ],
    lights: [
      { at: [185, -352, 45], color: '#ff2b2b' },
      { at: [185, 352, 45], color: '#2bff6a' },
      { at: [612, 0, 174], color: '#ffffff', strobe: true, size: 0.16 }
    ],
    summary: {
      uk: 'Літак на трьох моторах, який злітає та сідає вертикально.',
      en: 'A three-motor aeroplane that takes off and lands vertically.'
    },
    body: { uk: [], en: [] },
    calc: true,
    specs: [
      [{ uk: 'Розмах крила', en: 'Wingspan' }, { uk: '1,1 м', en: '1.1 m' }],
      [{ uk: 'Довжина', en: 'Length' }, { uk: '0,81 м', en: '0.81 m' }],
      [{ uk: 'Злітна маса', en: 'Take-off weight' }, { uk: '≈ 1 кг', en: '≈ 1 kg' }],
      [{ uk: 'Корисне навантаження', en: 'Payload' }, { uk: '≈ 200 г', en: '≈ 200 g' }],
      [{ uk: 'Навантаження на крило', en: 'Wing loading' }, { uk: '5,3 кг/м²', en: '5.3 kg/m²' }],
      [{ uk: 'Силова установка', en: 'Powerplant' }, { uk: '3 мотори', en: '3 motors' }],
      [{ uk: 'Гвинти', en: 'Propellers' }, '10×5″'],
      [{ uk: 'Швидкість звалювання', en: 'Stall speed' }, { uk: '30 км/год', en: '30 km/h' }],
      [{ uk: 'Крейсерська швидкість', en: 'Cruise speed' }, { uk: '45–55 км/год', en: '45–55 km/h' }],
      [{ uk: 'Час польоту', en: 'Flight time' }, { uk: '15–20 хв', en: '15–20 min' }]
    ]
  },
  {
    id: 'ares',
    code: 'UAV-02',
    name: { uk: 'Ares', en: 'Ares' },
    type: { uk: 'Літальне крило', en: 'Flying wing' },
    model: 'models/ares.stl?v=2',        // умовний масштаб: розмах = 1000, справжні розміри закриті
    rotate: [-90, 0, 180],
    finish: {
      '3,3,4': [0.05, 0.5, 0.22, 0],       // фюзеляж
      '4,4,5': [0.05, 0.55, 0.18, 0],       // кришка
      '14,15,16': [0.1, 0.46, 0.45, 0],    // крила
      '8,9,10': [0.1, 0.5, 0.35, 0],     // елевони
      '6,6,7': [0.2, 0.45, 0.3, 0],
      '31,4,2': [0, 0.45, 0.5, 0.4],       // акценти
      '31,31,31': [0, 0.35, 0.3, 1.2],       // очі
      '9,10,11': [0.7, 0.35, 0.3, 0],      // камера
      '1,2,5': [0.2, 0.05, 1, 0]           // лінза
    },
    props: [{ at: [307.22, 0, 10], r: 65.56, thrust: [-1, 0, 0], dir: 1, motor: 17.22, tip: '#ff2412' }],
    lights: [
      { at: [261.11, -501.67, 11.11], color: '#ff2b2b' },
      { at: [261.11, 501.67, 11.11], color: '#2bff6a' },
      { at: [363.89, -500, 11.11], color: '#ffffff', strobe: true, size: 0.16 },
      { at: [363.89, 500, 11.11], color: '#ffffff', strobe: true, size: 0.16 }
    ],
    summary: {
      uk: 'Літальне крило з камерою в носі та штовхальним гвинтом.',
      en: 'A flying wing with a nose camera and a pusher propeller.'
    },
    body: { uk: [], en: [] },
    calc: true,
    specs: [
      [{ uk: 'Розмах крила', en: 'Wingspan' }, 'restricted'],
      [{ uk: 'Довжина', en: 'Length' }, 'restricted'],
      [{ uk: 'Злітна маса', en: 'Take-off weight' }, 'restricted'],
      [{ uk: 'Корисне навантаження', en: 'Payload' }, 'restricted'],
      [{ uk: 'Дальність', en: 'Range' }, { uk: '120+ км', en: '120+ km' }]
    ]
  },
  {
    id: 'uav-03',
    code: 'UAV-03',
    secret: true,
    name: { uk: 'Restricted', en: 'Restricted' },
    type: { uk: 'Тсс…', en: 'Shh…' },
    model: null,
    summary: {
      uk: 'Про цей поки що не розповідаю. Зазирни пізніше.',
      en: 'Not talking about this one yet. Check back later.'
    },
    body: { uk: [], en: [] },
    specs: [
      [{ uk: 'Тип', en: 'Type' }, 'secret'],
      [{ uk: 'Розмір', en: 'Size' }, 'secret'],
      [{ uk: 'Призначення', en: 'Purpose' }, 'secret']
    ]
  }
];
