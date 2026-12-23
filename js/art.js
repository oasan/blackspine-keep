(function () {
  const images = new Map();
  const rooms = new Map();
  const roomTints = ['#86582e', '#193c64', '#2a5149', '#795728', '#58376d', '#07111a', '#493550', '#304d74'];
  const floors = [
    { asset: 'room-entry', name: 'ВРАТА БАШНИ' },
    { asset: 'room', name: 'КАМЕННЫЙ ЯРУС' },
    { asset: 'room-garden', name: 'ЗАРОСШАЯ ГАЛЕРЕЯ', walkRatio: 0.72 },
    { asset: 'room-vault', name: 'ХРАНИЛИЩЕ КЛЮЧА' },
    { asset: 'room-ritual', name: 'РИТУАЛЬНЫЙ ЗАЛ', walkRatio: 0.78 },
    { asset: 'room-crypt', name: 'ТЁМНЫЙ СКЛЕП', walkRatio: 0.79 },
    { asset: 'room-prison', name: 'ТЕМНИЦА', walkRatio: 0.775 },
    { asset: 'room-roof', name: 'КРЫША БАШНИ', walkRatio: 0.785 }
  ];
  const files = {
    room: 'room-v1.png', hero: 'hero-v1.png', spider: 'spider-v1.png', web: 'web-v1.png',
    torch: 'torch-v1.png', sword: 'sword-v1.png', 'hero-trapped': 'hero-trapped-v1.png', ladder: 'ladder-v1.png',
    'room-entry': 'room-entry-v2.png', 'room-garden': 'room-garden-v2.png', 'room-vault': 'room-vault-v2.png',
    'room-ritual': 'room-ritual-v2.png', 'room-crypt': 'room-crypt-v2.png',
    'room-prison': 'room-prison-v2.png', 'room-roof': 'room-roof-v2.png'
  };
  // Source rectangles omit transparent padding; PNG originals stay intact.
  const bounds = {
    hero: [60, 57, 1045, 1229], 'hero-trapped': [60, 57, 1045, 1229],
    spider: [55, 126, 1573, 707], web: [2, 1, 1118, 1401],
    torch: [445, 20, 258, 1330], sword: [323, 28, 378, 1479], ladder: [308, 13, 333, 1634]
  };
  const art = {
    enabled: true,
    floors,
    get(name) { return this.enabled ? images.get(name) : undefined; },
    room(floor) {
      const image = this.get(floors[floor].asset) || this.get('room');
      if (!image) return;
      // Rebuild if a themed image finishes loading after its fallback room.
      if (rooms.get(floor)?.image !== image) {
        const surface = document.createElement('canvas');
        surface.width = 880; surface.height = 187;
        const context = surface.getContext('2d');
        context.fillStyle = '#0a1018'; context.fillRect(0, 0, 880, 187);
        context.save();
        const walkRatio = image === this.get('room') ? 0.8 : (floors[floor].walkRatio ?? 0.8);
        context.drawImage(image, 0, 150 - walkRatio * 187, 880, 187);
        context.restore();
        context.fillStyle = roomTints[floor];
        context.globalAlpha = floor === 5 ? 0.25 : 0.04;
        context.fillRect(0, 0, 880, 187);
        rooms.set(floor, { image, surface });
      }
      return rooms.get(floor).surface;
    },
    sprite(context, name, x, feetY, maxWidth, maxHeight) {
      const image = this.get(name);
      if (!image) return;
      const [sx, sy, sw, sh] = bounds[name] || [0, 0, image.naturalWidth, image.naturalHeight];
      const scale = Math.min(maxWidth / sw, maxHeight / sh);
      const width = sw * scale, height = sh * scale;
      context.drawImage(image, sx, sy, sw, sh, x - width / 2, feetY - height, width, height);
    },
    prop(context, name, gripX, gripY, maxWidth, maxHeight, angle, gripFraction) {
      const image = this.get(name);
      if (!image) return;
      const [sx, sy, sw, sh] = bounds[name] || [0, 0, image.naturalWidth, image.naturalHeight];
      const scale = Math.min(maxWidth / sw, maxHeight / sh);
      const width = sw * scale, height = sh * scale;
      context.save(); context.translate(gripX, gripY); context.rotate(angle);
      context.drawImage(image, sx, sy, sw, sh, -width / 2, -height * gripFraction, width, height);
      context.restore();
    },
    ready: Promise.all(Object.entries(files).map(([name, file]) => new Promise(resolve => {
      const image = new Image();
      image.onload = () => { images.set(name, image); resolve({ name, loaded: true }); };
      image.onerror = () => resolve({ name, loaded: false });
      image.src = `images/art/${file}`;
    })))
  };
  window.KeepArt = art;
})();
