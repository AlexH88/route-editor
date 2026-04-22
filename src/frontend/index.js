import './styles.css';

let map, markersLayer, routeLayer, token, currentRouteId = [], points = [];

async function login() {
  const email = prompt('Email (admin@example.com)');
  const pwd = prompt('Password (admin123)');
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: pwd })
  });
  const data = await res.json();
  if (data.token) {
    token = data.token;
    localStorage.setItem('token', token);
    initMap();
    loadRoutes();
  } else alert('Login failed');
}

function initMap() {
  map = L.map('map').setView([55.76, 37.64], 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);
  markersLayer = L.layerGroup().addTo(map);
  routeLayer = L.layerGroup().addTo(map);
  map.on('click', (e) => addPoint(e.latlng.lat, e.latlng.lng));
}

function addPoint(lat, lng) {
  if (!token) return;
  points.push({ lat, lng });
  updateMarkers();
  drawRoute();
}

function updateMarkers() {
  markersLayer.clearLayers();
  points.forEach((p, i) => L.marker([p.lat, p.lng]).bindPopup(`Точка ${i+1}`).addTo(markersLayer));
}

function drawRoute() {
  routeLayer.clearLayers();
  if (points.length > 1) {
    const latlngs = points.map(p => [p.lat, p.lng]);
    L.polyline(latlngs, { color: 'blue' }).addTo(routeLayer);
  }
}

async function saveRoute() {
  const name = document.getElementById('routeName').value;
  if (!name) return alert('Введите название');
  const res = await fetch('/api/routes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name, description: '' })
  });
  const route = await res.json();
  for (let i = 0; i < points.length; i++) {
    await fetch(`/api/routes/${route.id}/points`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ latitude: points[i].lat, longitude: points[i].lng, order: i })
    });
  }
  alert('Сохранено');
  loadRoutes();
}

async function loadRoutes() {
  const res = await fetch('/api/routes', { headers: { Authorization: `Bearer ${token}` } });
  const routes = await res.json();
  const select = document.getElementById('routeList');
  select.innerHTML = '<option value="">Выберите маршрут</option>';
  routes.forEach(r => {
    const opt = document.createElement('option');
    opt.value = r.id;
    opt.textContent = r.name;
    select.appendChild(opt);
  });
}

async function loadRoute() {
  const id = document.getElementById('routeList').value;
  if (!id) return;
  const res = await fetch(`/api/routes/${id}`, { headers: { Authorization: `Bearer ${token}` } });
  const route = await res.json();
  points = route.points.map(p => ({ lat: p.latitude, lng: p.longitude }));
  updateMarkers();
  drawRoute();
  document.getElementById('routeName').value = route.name;
}

// WebRTC (упрощённо)
let socket, localStream, pc;
async function startStream() {
  const roomId = prompt('Room ID');
  if (!roomId) return;
  socket = io();
  socket.emit('stream:create', { roomId }, (res) => { if (res.error) alert(res.error); });
  localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  document.getElementById('localVideo').srcObject = localStream;
  pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
  pc.onicecandidate = e => e.candidate && socket.emit('stream:ice', { to: null, candidate: e.candidate, roomId });
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  socket.emit('stream:offer', { to: null, offer, roomId });
}

function joinStream() {
  const roomId = prompt('Room ID');
  if (!roomId) return;
  socket = io();
  socket.emit('stream:join', { roomId });
  pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  pc.ontrack = e => document.getElementById('remoteVideo').srcObject = e.streams[0];
  socket.on('stream:offer', async ({ from, offer }) => {
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    socket.emit('stream:answer', { to: from, answer, roomId });
  });
  socket.on('stream:ice', ({ candidate }) => pc.addIceCandidate(new RTCIceCandidate(candidate)));
}

document.getElementById('saveRoute').onclick = saveRoute;
document.getElementById('loadRoute').onclick = loadRoute;
document.getElementById('startStream').onclick = startStream;
document.getElementById('joinStream').onclick = joinStream;

login();