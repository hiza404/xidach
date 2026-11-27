import * as THREE from '../vendor/three.module.js';
import * as TWEEN from '../vendor/tween.esm.js';

/**
 * ThreeTable3D - Engine đồ họa 3D WebGL Bàn chơi Xì Dách & Tiến Lên
 * Mô phỏng chính xác bàn oval viền da khâu nỉ xanh theo ảnh mẫu Tiến Lên GameVH
 */
export class ThreeTable3D {
  constructor(containerElement) {
    this.container = containerElement;
    this.scene = null;
    this.camera = null;
    this.renderer = null;

    // 6 ghế: 0 (Cái), 1 (Trái trên), 2 (Trái dưới), 3 (BẠN - Đáy bàn), 4 (Phải dưới), 5 (Phải trên)
    this.seatCardMeshes = [[], [], [], [], [], []];
    this.deckMesh = null;
    this.chipMeshes = [[], [], [], [], [], []];

    this.cardTextureCache = new Map();
    this.cardBackTexture = null;

    // Tọa độ 3D của 6 vị trí quanh bàn oval (x, y, z)
    this.seat3DPositions = [
      { x: 0, y: 0.15, z: -3.8 },   // Ghế 0: Nhà Cái (Phía trên)
      { x: -6.2, y: 0.15, z: -1.8 }, // Ghế 1: Phía trái trên
      { x: -5.0, y: 0.15, z: 2.2 },  // Ghế 2: Phía trái dưới
      { x: 0, y: 0.15, z: 3.8 },    // Ghế 3: BẠN (Gần camera nhất, chính giữa đáy bàn)
      { x: 5.0, y: 0.15, z: 2.2 },   // Ghế 4: Phía phải dưới
      { x: 6.2, y: 0.15, z: -1.8 }   // Ghế 5: Phía phải trên
    ];

    this.init();
  }

  init() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    // 1. Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1e0e05); // Màu nền sàn gỗ ấm cúng

    // 2. Camera góc phối cảnh chuẩn
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.camera.position.set(0, 14, 11);
    this.camera.lookAt(0, 0, 0.2);

    // 3. WebGL Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // 4. Ánh sáng
    this.setupLighting();

    // 5. Kết cấu sàn gỗ 3D
    this.buildWoodFloor();

    // 6. Texture lưng bài Hoàng gia GameVH
    const textureLoader = new THREE.TextureLoader();
    this.cardBackTexture = textureLoader.load('assets/cards/card_back.png');

    // 7. Dựng Bàn chơi 3D chuẩn ảnh mẫu
    this.build3DTable();

    // 8. Cọc bài giữa bàn (đã dùng cọc bài 2D vector sắc nét kèm tổng xu gọn gàng)
    // this.buildCenterDeck();

    // 9. Resize
    window.addEventListener('resize', () => this.onWindowResize());

    // 10. Vòng lặp render
    this.animate();
  }

  setupLighting() {
    // Ánh sáng môi trường ấm áp, tươi vui
    const ambientLight = new THREE.AmbientLight(0xfff3e6, 0.95);
    this.scene.add(ambientLight);

    // Đèn rọi sân khấu (Spotlight chiếu thẳng vào nỉ bàn)
    const spotLight = new THREE.SpotLight(0xfffaec, 1.6);
    spotLight.position.set(0, 18, 4);
    spotLight.angle = Math.PI / 3.8;
    spotLight.penumbra = 0.45;
    spotLight.castShadow = true;
    spotLight.shadow.mapSize.width = 1024;
    spotLight.shadow.mapSize.height = 1024;
    spotLight.shadow.bias = -0.0005;
    this.scene.add(spotLight);

    // Đèn ấm góc bàn tạo ánh phản chiếu da thuộc
    const rimWarmLight = new THREE.PointLight(0xffaa44, 0.5, 30);
    rimWarmLight.position.set(0, 8, -6);
    this.scene.add(rimWarmLight);

    const rimWarmLight2 = new THREE.PointLight(0xffaa44, 0.5, 30);
    rimWarmLight2.position.set(0, 8, 6);
    this.scene.add(rimWarmLight2);
  }

  buildWoodFloor() {
    // Tạo texture sàn gỗ ván ngang chân thực
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    const plankH = 64;
    const colors = ['#623719', '#713f1d', '#532d13', '#7a4623'];

    for (let y = 0; y < 512; y += plankH) {
      const colIdx = Math.floor(y / plankH) % colors.length;
      ctx.fillStyle = colors[colIdx];
      ctx.fillRect(0, y, 512, plankH);

      // Vân gỗ mảnh
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      for (let i = 0; i < 5; i++) {
        const lineY = y + (i * 12) + (Math.random() * 4);
        ctx.fillRect(0, lineY, 512, 1.5);
      }

      // Rãnh giữa các ván gỗ
      ctx.fillStyle = '#2c1407';
      ctx.fillRect(0, y + plankH - 2, 512, 2);

      // Đinh tán ván gỗ
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.arc(30, y + plankH / 2, 2.5, 0, Math.PI * 2);
      ctx.arc(480, y + plankH / 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const floorTexture = new THREE.CanvasTexture(canvas);
    floorTexture.wrapS = THREE.RepeatWrapping;
    floorTexture.wrapT = THREE.RepeatWrapping;
    floorTexture.repeat.set(8, 8);

    const floorGeo = new THREE.PlaneGeometry(60, 45);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTexture,
      roughness: 0.65,
      metalness: 0.1
    });

    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -1.5;
    floorMesh.receiveShadow = true;
    this.scene.add(floorMesh);
  }

  build3DTable() {
    // 1. Mặt Nỉ Xanh Oval (Stadium Shape)
    const feltShape = new THREE.Shape();
    const w = 8.2;
    const h = 4.8;
    feltShape.moveTo(-w + 3.2, -h);
    feltShape.lineTo(w - 3.2, -h);
    feltShape.absarc(w - 3.2, 0, h, -Math.PI / 2, Math.PI / 2, false);
    feltShape.lineTo(-w + 3.2, h);
    feltShape.absarc(-w + 3.2, 0, h, Math.PI / 2, -Math.PI / 2, false);

    const feltTexture = this.generateFeltTexture();
    const feltGeo = new THREE.ShapeGeometry(feltShape);
    const feltMat = new THREE.MeshStandardMaterial({
      map: feltTexture,
      roughness: 0.75,
      metalness: 0.05
    });

    const feltMesh = new THREE.Mesh(feltGeo, feltMat);
    feltMesh.rotation.x = -Math.PI / 2;
    feltMesh.position.y = 0;
    feltMesh.receiveShadow = true;
    this.scene.add(feltMesh);

    // 2. Viền gỗ trong bàn (Inner Wood Ledge)
    const innerLedgeShape = new THREE.Shape();
    const lw = w + 0.35;
    const lh = h + 0.35;
    innerLedgeShape.moveTo(-lw + 3.2, -lh);
    innerLedgeShape.lineTo(lw - 3.2, -lh);
    innerLedgeShape.absarc(lw - 3.2, 0, lh, -Math.PI / 2, Math.PI / 2, false);
    innerLedgeShape.lineTo(-lw + 3.2, lh);
    innerLedgeShape.absarc(-lw + 3.2, 0, lh, Math.PI / 2, -Math.PI / 2, false);

    const feltHole = new THREE.Path();
    feltHole.moveTo(-w + 3.2, -h);
    feltHole.lineTo(w - 3.2, -h);
    feltHole.absarc(w - 3.2, 0, h, -Math.PI / 2, Math.PI / 2, false);
    feltHole.lineTo(-w + 3.2, h);
    feltHole.absarc(-w + 3.2, 0, h, Math.PI / 2, -Math.PI / 2, false);
    innerLedgeShape.holes.push(feltHole);

    const innerLedgeGeo = new THREE.ExtrudeGeometry(innerLedgeShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.05,
      bevelThickness: 0.05
    });
    const innerLedgeMat = new THREE.MeshStandardMaterial({
      color: 0x8a451d,
      roughness: 0.35,
      metalness: 0.2
    });
    const innerLedgeMesh = new THREE.Mesh(innerLedgeGeo, innerLedgeMat);
    innerLedgeMesh.rotation.x = -Math.PI / 2;
    innerLedgeMesh.position.y = -0.05;
    this.scene.add(innerLedgeMesh);

    // 3. Đệm Da Khâu Nâu Dày Bên Ngoài (Thick Brown Stitched Leather Armrest)
    const rimShape = new THREE.Shape();
    const rw = w + 1.25;
    const rh = h + 1.25;
    rimShape.moveTo(-rw + 3.2, -rh);
    rimShape.lineTo(rw - 3.2, -rh);
    rimShape.absarc(rw - 3.2, 0, rh, -Math.PI / 2, Math.PI / 2, false);
    rimShape.lineTo(-rw + 3.2, rh);
    rimShape.absarc(-rw + 3.2, 0, rh, Math.PI / 2, -Math.PI / 2, false);

    const ledgeHole = new THREE.Path();
    ledgeHole.moveTo(-lw + 3.2, -lh);
    ledgeHole.lineTo(lw - 3.2, -lh);
    ledgeHole.absarc(lw - 3.2, 0, lh, -Math.PI / 2, Math.PI / 2, false);
    ledgeHole.lineTo(-lw + 3.2, lh);
    ledgeHole.absarc(-lw + 3.2, 0, lh, Math.PI / 2, -Math.PI / 2, false);
    rimShape.holes.push(ledgeHole);

    const rimExtrude = {
      depth: 0.45,
      bevelEnabled: true,
      bevelSegments: 5,
      steps: 1,
      bevelSize: 0.22,
      bevelThickness: 0.22
    };

    const rimGeo = new THREE.ExtrudeGeometry(rimShape, rimExtrude);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x663317, // Màu nâu caramel da bò ấm áp
      roughness: 0.38,
      metalness: 0.25
    });

    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.rotation.x = -Math.PI / 2;
    rimMesh.position.y = -0.22;
    rimMesh.castShadow = true;
    rimMesh.receiveShadow = true;
    this.scene.add(rimMesh);

    // 4. Bệ đỡ chân bàn
    const baseGeo = new THREE.CylinderGeometry(5.5, 6.2, 2.5, 32);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x220e04, roughness: 0.8 });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -1.45;
    this.scene.add(baseMesh);
  }

  generateFeltTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');

    // Nền nỉ xanh ngọc bích gradient tươi sáng (vui vẻ, thư thái, hiện đại)
    const rad = ctx.createRadialGradient(512, 320, 50, 512, 320, 500);
    rad.addColorStop(0, '#1cb85c');
    rad.addColorStop(0.55, '#138b43');
    rad.addColorStop(1, '#0c5c2a');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 1024, 640);

    // Họa tiết nỉ mịn
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    for (let i = 0; i < 2000; i++) {
      const rx = Math.random() * 1024;
      const ry = Math.random() * 640;
      ctx.fillRect(rx, ry, 1.5, 1.5);
    }

    // Đường viền vàng kim in chìm (Inner Gold Line)
    ctx.strokeStyle = 'rgba(241, 196, 15, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(60, 45, 904, 550);

    // Họa tiết 4 chất bài ở 4 góc bàn tạo không khí bài vui nhộn
    ctx.fillStyle = 'rgba(255, 215, 0, 0.18)';
    ctx.font = 'bold 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♠', 140, 110);
    ctx.fillText('♥', 884, 110);
    ctx.fillText('♦', 140, 530);
    ctx.fillText('♣', 884, 530);

    // Dòng chữ mạ vàng thân thiện giữa bàn
    ctx.fillStyle = 'rgba(255, 215, 0, 0.28)';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.fillText('★ ĐẤU TRÍ 21 STUD ★', 512, 310);

    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillText('VUI VẺ • CÔNG BẰNG • GIẢI TRÍ BẠN BÈ', 512, 345);

    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  buildCenterDeck() {
    const cardGeo = new THREE.BoxGeometry(1.3, 0.016, 1.85);
    const deckGroup = new THREE.Group();

    // 10 lá xếp chồng tạo cọc bài
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xffffff : 0xaa2222,
        roughness: 0.5
      });
      const c = new THREE.Mesh(cardGeo, mat);
      c.position.y = i * 0.018;
      c.rotation.y = (Math.random() - 0.5) * 0.03;
      c.castShadow = true;
      deckGroup.add(c);
    }

    // Lá trên cùng có hoa văn Trống Đồng
    const topMat = new THREE.MeshStandardMaterial({
      map: this.cardBackTexture,
      roughness: 0.35
    });
    const topCard = new THREE.Mesh(cardGeo, topMat);
    topCard.position.y = 10 * 0.018;
    topCard.castShadow = true;
    deckGroup.add(topCard);

    deckGroup.position.set(0, 0.02, 0);
    this.scene.add(deckGroup);
    this.deckMesh = deckGroup;
  }

  generateCardBackTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');

    // Nền đỏ thẫm truyền thống
    ctx.fillStyle = '#8b0000';
    ctx.fillRect(0, 0, 256, 360);

    // Viền kép vàng hoàng gia
    ctx.strokeStyle = '#f1c40f';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 236, 340);
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, 224, 328);

    // Họa tiết quả trám đan chéo
    ctx.strokeStyle = 'rgba(241, 196, 15, 0.28)';
    ctx.lineWidth = 1.5;
    for (let x = -360; x < 600; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 360, 360);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x, 360);
      ctx.lineTo(x + 360, 0);
      ctx.stroke();
    }

    // Biểu tượng mặt trời / chim hạc Trống Đồng ở giữa
    ctx.strokeStyle = '#f1c40f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 180, 42, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f1c40f';
    ctx.font = 'bold 36px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('☀', 128, 180);

    const texture = new THREE.CanvasTexture(canvas);
    return texture;
  }

  getCardFaceTexture(name, suit) {
    const key = `${name}_${suit}`;
    if (this.cardTextureCache.has(key)) {
      return this.cardTextureCache.get(key);
    }

    const loader = new THREE.TextureLoader();
    const texture = loader.load(`assets/cards/${key}.png`);
    this.cardTextureCache.set(key, texture);
    return texture;
  }

  create3DCardMesh(cardData) {
    const geo = new THREE.BoxGeometry(1.3, 0.016, 1.85);

    const isHidden = cardData.isHidden;
    const faceTex = isHidden ? this.cardBackTexture : this.getCardFaceTexture(cardData.name, cardData.suit);

    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    const backMat = new THREE.MeshStandardMaterial({ map: this.cardBackTexture, roughness: 0.4 });
    const frontMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.3 });

    const materials = [
      edgeMat,
      edgeMat,
      backMat,  // Mặt trên khi chưa lật
      frontMat, // Mặt dưới
      edgeMat,
      edgeMat
    ];

    const mesh = new THREE.Mesh(geo, materials);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  dealCardToSeat(seatIndex, cardData, cardIndex) {
    const targetSeatPos = this.seat3DPositions[seatIndex] || { x: 0, y: 0.15, z: 0 };
    const cardMesh = this.create3DCardMesh(cardData);

    // Xuất phát từ cọc bài giữa bàn
    cardMesh.position.set(0, 0.25, 0);
    cardMesh.rotation.y = (Math.random() - 0.5) * 0.2;
    this.scene.add(cardMesh);

    if (!this.seatCardMeshes[seatIndex]) {
      this.seatCardMeshes[seatIndex] = [];
    }
    this.seatCardMeshes[seatIndex].push(cardMesh);

    // Độ lệch theo số lá trên tay (hình nan quạt nhẹ)
    const cardSpacing = 0.55;
    const targetX = targetSeatPos.x + (cardIndex * cardSpacing) - 0.5;
    const targetZ = targetSeatPos.z + (cardIndex * 0.05);
    const targetY = 0.12 + (cardIndex * 0.025);
    const targetRotY = (cardIndex - 1) * 0.08;

    // Quỹ đạo bay 3D hình parabol
    const startPos = { x: 0, y: 0.25, z: 0 };
    const animData = { x: startPos.x, y: startPos.y, z: startPos.z, p: 0 };

    new TWEEN.Tween(animData)
      .to({ x: targetX, y: targetY, z: targetZ, p: 1 }, 420)
      .easing(TWEEN.Easing.Cubic.Out)
      .onUpdate(() => {
        // Độ cao nhảy parabol khi bay
        const arcY = Math.sin(animData.p * Math.PI) * 1.5;
        cardMesh.position.set(animData.x, animData.y + arcY, animData.z);
        cardMesh.rotation.y = animData.p * targetRotY;
      })
      .onComplete(() => {
        cardMesh.position.set(targetX, targetY, targetZ);
        cardMesh.rotation.y = targetRotY;

        // Nếu lá bài của BẠN hoặc lật ngửa -> Tự động lật 3D
        if (!cardData.isHidden) {
          this.flipCardMesh3D(cardMesh);
        }
      })
      .start();
  }

  flipCardMesh3D(cardMesh) {
    const curRot = { x: cardMesh.rotation.x, z: cardMesh.rotation.z };
    new TWEEN.Tween(curRot)
      .to({ x: Math.PI, z: 0 }, 350)
      .easing(TWEEN.Easing.Quadratic.Out)
      .onUpdate(() => {
        cardMesh.rotation.x = curRot.x;
        cardMesh.rotation.z = curRot.z;
      })
      .start();
  }

  flipSeatCard(seatIndex, cardIndex, cardData) {
    const cards = this.seatCardMeshes[seatIndex];
    if (!cards || !cards[cardIndex]) return;

    const mesh = cards[cardIndex];
    if (mesh.materials && mesh.materials[3]) {
      mesh.materials[3].map = this.getCardFaceTexture(cardData.name, cardData.suit);
      mesh.materials[3].needsUpdate = true;
    }
    this.flipCardMesh3D(mesh);
  }

  clearAllCards() {
    for (let s = 0; s < 6; s++) {
      if (this.seatCardMeshes[s]) {
        this.seatCardMeshes[s].forEach(mesh => {
          this.scene.remove(mesh);
          if (mesh.geometry) mesh.geometry.dispose();
        });
        this.seatCardMeshes[s] = [];
      }
    }
  }

  onWindowResize() {
    if (!this.container || !this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    TWEEN.update();
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
