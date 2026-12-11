"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export function HeroField() {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.1, 6.2);
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);
    const columns = 38;
    const rows = 23;
    const positions = new Float32Array(columns * rows * 3);
    let pointer = 0;
    for (let y = 0; y < rows; y += 1) for (let x = 0; x < columns; x += 1) {
      const index = (y * columns + x) * 3;
      positions[index] = (x / (columns - 1) - 0.5) * 8;
      positions[index + 1] = (y / (rows - 1) - 0.5) * 4.5;
      positions[index + 2] = 0;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color: 0xff4b1f, size: 0.026, transparent: true, opacity: 0.48, sizeAttenuation: true });
    const points = new THREE.Points(geometry, material);
    points.rotation.z = -0.12;
    scene.add(points);
    const lineGeometry = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 70 }, (_, i) => new THREE.Vector3((i / 69 - .5) * 8, Math.sin(i / 69 * Math.PI) * .7 - .9, .1)));
    const line = new THREE.Line(lineGeometry, new THREE.LineBasicMaterial({ color: 0xff4b1f, transparent: true, opacity: .25 }));
    scene.add(line);
    const resize = () => {
      const width = host.clientWidth || 600;
      const height = host.clientHeight || 500;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const move = (event: PointerEvent) => { pointer = (event.clientX / window.innerWidth - .5) * .3; };
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", move, { passive: true });
    let frame = 0;
    const render = (time = 0) => {
      const attribute = geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < attribute.count; i += 1) {
        const x = attribute.getX(i);
        const y = attribute.getY(i);
        attribute.setZ(i, Math.sin(x * 1.2 + time * .00035) * .18 + Math.cos(y * 1.6 + time * .00025) * .13);
      }
      attribute.needsUpdate = true;
      points.rotation.y += (pointer - points.rotation.y) * .025;
      renderer.render(scene, camera);
      if (!reduced) frame = requestAnimationFrame(render);
    };
    render();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
      geometry.dispose(); lineGeometry.dispose(); material.dispose(); renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  return <div ref={mount} className="hero-canvas" aria-hidden="true" />;
}
