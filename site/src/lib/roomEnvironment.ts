import { BackSide, BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight, Scene } from "three";

/**
 * The studio room the metal mark reflects: three.js r160's RoomEnvironment (MIT, after Google model-viewer's
 * EnvironmentScene), kept as it was. Later three.js versions light the boxes and lower the room, which renders the
 * mark darker than the design. Feed it to PMREMGenerator.fromScene.
 */
export class RoomEnvironment extends Scene {
  constructor() {
    super();
    const geometry = new BoxGeometry();
    geometry.deleteAttribute("uv");
    const roomMaterial = new MeshStandardMaterial({ side: BackSide });
    const boxMaterial = new MeshStandardMaterial();

    const mainLight = new PointLight(0xffffff, 900, 28, 2);
    mainLight.position.set(0.418, 16.199, 0.3);
    this.add(mainLight);

    const room = new Mesh(geometry, roomMaterial);
    room.position.set(-0.757, 13.219, 0.717);
    room.scale.set(31.713, 28.305, 28.591);
    this.add(room);

    // [position, y rotation, scale]
    const boxes: [number, number, number, number, number, number, number][] = [
      [-10.906, 2.009, 1.846, -0.195, 2.328, 7.905, 4.651],
      [-5.607, -0.754, -0.758, 0.994, 1.97, 1.534, 3.955],
      [6.167, 0.857, 7.803, 0.561, 3.927, 6.285, 3.687],
      [-2.017, 0.018, 6.124, 0.333, 2.002, 4.566, 2.064],
      [2.291, -0.756, -2.621, -0.286, 1.546, 1.552, 1.496],
      [-2.193, -0.369, -5.547, 0.516, 3.875, 3.487, 2.986],
    ];
    for (const [x, y, z, ry, sx, sy, sz] of boxes) {
      const box = new Mesh(geometry, boxMaterial);
      box.position.set(x, y, z);
      box.rotation.set(0, ry, 0);
      box.scale.set(sx, sy, sz);
      this.add(box);
    }

    // area lights: [position, scale, intensity]: -x right, -x left, +x, +z, -z, +y
    const lights: [number, number, number, number, number, number, number][] = [
      [-16.116, 14.37, 8.208, 0.1, 2.428, 2.739, 50],
      [-16.109, 18.021, -8.207, 0.1, 2.425, 2.751, 50],
      [14.904, 12.198, -1.832, 0.15, 4.265, 6.331, 17],
      [-0.462, 8.89, 14.52, 4.38, 5.441, 0.088, 43],
      [3.235, 11.486, -12.541, 2.5, 2.0, 0.1, 20],
      [0.0, 20.0, 0.0, 1.0, 0.1, 1.0, 100],
    ];
    for (const [x, y, z, sx, sy, sz, intensity] of lights) {
      const material = new MeshBasicMaterial();
      material.color.setScalar(intensity);
      const light = new Mesh(geometry, material);
      light.position.set(x, y, z);
      light.scale.set(sx, sy, sz);
      this.add(light);
    }
  }

  dispose() {
    const resources = new Set<{ dispose: () => void }>();
    this.traverse((o) => {
      if (o instanceof Mesh) {
        resources.add(o.geometry);
        resources.add(o.material);
      }
    });
    for (const r of resources) r.dispose();
  }
}
