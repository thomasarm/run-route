const API_KEY = "eyJvcmciOiI1YjNjZTM1OTc4NTExMTAwMDFjZjYyNDgiLCJpZCI6IjMzYTAwZDgzNTMxMzRiYjBiMWJkMjVmZWNkMGM3NGQyIiwiaCI6Im11cm11cjY0In0=";

const map = L.map('map', {
  rotate: true,
  touchRotate: true,
  bearing: 0
}).setView([43.2965, 5.3698], 13);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© OpenStreetMap contributors'
}).addTo(map);

let mode = null;
let startMarker = null;
let endMarker = null;
let userMarker = null;
let detourMarkers = [];
let routeLines = [];
let generatedRoutes = [];
let selectedRouteIndex = null;
let mapLocked = false;
let isRunMode = false;
let runWatchId = null;
let isOrientationMode = false;
let orientationListener = null;
const OFF_ROUTE_THRESHOLD_METERS = 40;
const REJOIN_RECALC_METERS = 30;
let wasOffRoute = false;
let rejoinLine = null;
let lastRejoinRequestPosition = null;
let isRejoinRequestInFlight = false;
let requiredPoints = [];
let requiredPointMarkers = [];
let createStep = 1;
let lastBaseDistanceKm = null;

const startBtn = document.getElementById('startBtn');
const endBtn = document.getElementById('endBtn');
const resetBtn = document.getElementById('resetBtn');
const detourBtn = document.getElementById('detourBtn');
const exportGpxBtn = document.getElementById('exportGpxBtn');
const saveRouteBtn = document.getElementById('saveRouteBtn');
const savedRoutesBtn = document.getElementById('savedRoutesBtn');
const requiredPointBtn = document.getElementById('requiredPointBtn');
const clearRequiredPointsBtn = document.getElementById('clearRequiredPointsBtn');
const startRunBtn = document.getElementById('startRunBtn');
const orientationBtn = document.getElementById('orientationBtn');
const recenterBtn = document.getElementById('recenterBtn');
const finishRunBtn = document.getElementById('finishRunBtn');
const stopRunBtn = document.getElementById('stopRunBtn');
const savedRoutesPanel = document.getElementById('savedRoutesPanel');
const savedRoutesList = document.getElementById('savedRoutesList');
const targetDistanceInput = document.getElementById('targetDistance');
const status = document.getElementById('status');
const controls = document.getElementById('controls');
const stepStartOkBtn = document.getElementById('stepStartOkBtn');
const stepEndOkBtn = document.getElementById('stepEndOkBtn');
const stepBaseContinueBtn = document.getElementById('stepBaseContinueBtn');
const stepDistanceContinueBtn = document.getElementById('stepDistanceContinueBtn');
const stepGenerateBtn = document.getElementById('stepGenerateBtn');
const distanceBottomGroup = document.getElementById('distanceBottomGroup');
const distanceBottomInfo = document.getElementById('distanceBottomInfo');
const targetDistanceBottom = document.getElementById('targetDistanceBottom');
const stepDistanceBottomOkBtn = document.getElementById('stepDistanceBottomOkBtn');
const requiredBottomGroup = document.getElementById('requiredBottomGroup');
const resultsBottomGroup = document.getElementById('resultsBottomGroup');
const resultsRoutesList = document.getElementById('resultsRoutesList');
const resultsValidateBtn = document.getElementById('resultsValidateBtn');
const resultsActionsGroup = document.getElementById('resultsActionsGroup');
const resultsSaveBtn = document.getElementById('resultsSaveBtn');
const resultsRunBtn = document.getElementById('resultsRunBtn');
const resultsExportBtn = document.getElementById('resultsExportBtn');
const createBottomPanel = document.getElementById('createBottomPanel');
const createBottomPanelText = document.getElementById('createBottomPanelText');
const createBottomPanelSubtext = document.getElementById('createBottomPanelSubtext');
const runBottomBar = document.getElementById('runBottomBar');
const screenHome = document.getElementById('screenHome');
const screenCreate = document.getElementById('screenCreate');
const screenSaved = document.getElementById('screenSaved');
const screenRun = document.getElementById('screenRun');
const homeStartBtn = document.getElementById('homeStartBtn');
const homeSavedBtn = document.getElementById('homeSavedBtn');
const savedBackBtn = document.getElementById('savedBackBtn');

function showScreen(screenName) {
  screenHome.classList.add('screen-hidden');
  screenCreate.classList.add('screen-hidden');
  screenSaved.classList.add('screen-hidden');
  screenRun.classList.add('screen-hidden');

  if (screenName === 'home') {
    screenHome.classList.remove('screen-hidden');
  }

  if (screenName === 'create') {
    screenCreate.classList.remove('screen-hidden');
    setTimeout(() => map.invalidateSize(), 0);
  }

  if (screenName === 'saved') {
    screenSaved.classList.remove('screen-hidden');
    if (savedRoutesPanel.parentElement !== screenSaved) {
      screenSaved.appendChild(savedRoutesPanel);
    }
    savedRoutesPanel.classList.remove('hidden');
    renderSavedRoutes();
  }

  if (screenName === 'run') {
    screenRun.classList.remove('screen-hidden');
  }
}

function setControlVisibility(control, isVisible) {
  if (!control) return;
  if (isVisible) {
    control.classList.remove('hidden-control');
  } else {
    control.classList.add('hidden-control');
  }
}

function setCreateStep(step) {
  createStep = step;
  createBottomPanel.classList.remove('active');
  distanceBottomGroup.classList.add('hidden-control');
  requiredBottomGroup.classList.add('hidden-control');
  resultsBottomGroup.classList.add('hidden-control');
  resultsActionsGroup.classList.add('hidden-control');
  createBottomPanelSubtext.classList.add('hidden-control');

  const stepManagedControls = [
    startBtn,
    endBtn,
    detourBtn,
    exportGpxBtn,
    saveRouteBtn,
    requiredPointBtn,
    clearRequiredPointsBtn,
    startRunBtn,
    orientationBtn,
    recenterBtn,
    finishRunBtn,
    stopRunBtn,
    targetDistanceInput,
    stepStartOkBtn,
    stepEndOkBtn,
    stepBaseContinueBtn,
    stepDistanceContinueBtn,
    stepGenerateBtn
  ];

  stepManagedControls.forEach((control) => setControlVisibility(control, false));
  setControlVisibility(resetBtn, step > 2);
  setControlVisibility(savedRoutesBtn, step > 2);

  if (step === 1) {
    mode = 'start';
    createBottomPanelText.textContent = 'Sélectionner le point de départ';
    createBottomPanel.classList.add('active');
    setControlVisibility(stepStartOkBtn, true);
    status.textContent = 'Définir le point de départ';
    return;
  }

  if (step === 2) {
    mode = 'end';
    createBottomPanelText.textContent = 'Sélectionner le point d’arrivée';
    createBottomPanel.classList.add('active');
    setControlVisibility(stepEndOkBtn, true);
    status.textContent = 'Définir le point d’arrivée';
    return;
  }

  if (step === 3) {
    setControlVisibility(stepBaseContinueBtn, true);
    if (typeof lastBaseDistanceKm === 'number') {
      status.textContent = `Tracé de base : ${lastBaseDistanceKm.toFixed(2)} km`;
    } else {
      status.textContent = 'Tracé de base indisponible';
    }
    return;
  }

  if (step === 4) {
    createBottomPanelText.textContent = 'Objectif de distance';
    distanceBottomInfo.textContent = typeof lastBaseDistanceKm === 'number'
      ? `Tracé de base : ${lastBaseDistanceKm.toFixed(2)} km`
      : 'Tracé de base indisponible';
    targetDistanceBottom.value = targetDistanceInput.value;
    createBottomPanel.classList.add('active');
    distanceBottomGroup.classList.remove('hidden-control');
    status.textContent = 'Objectif de distance';
    return;
  }

  if (step === 5) {
    mode = 'required';
    createBottomPanelText.textContent = 'Points de passage obligatoires';
    createBottomPanelSubtext.textContent = 'Ajoute les points par lesquels tu veux passer, ou génère directement.';
    createBottomPanelSubtext.classList.remove('hidden-control');
    createBottomPanel.classList.add('active');
    requiredBottomGroup.classList.remove('hidden-control');
    setControlVisibility(requiredPointBtn, true);
    setControlVisibility(clearRequiredPointsBtn, true);
    setControlVisibility(stepGenerateBtn, true);
    setControlVisibility(resetBtn, false);
    setControlVisibility(savedRoutesBtn, false);
    status.textContent = 'Ajoute des points obligatoires puis génère';
    return;
  }

  if (step === 6) {
    mode = null;
    createBottomPanelText.textContent = 'Choisir un tracé';
    createBottomPanel.classList.add('active');
    resultsBottomGroup.classList.remove('hidden-control');
    renderResultsRouteList();
    status.textContent = 'Choisis un tracé puis valide';
  }
}

function renderResultsRouteList() {
  if (!generatedRoutes || generatedRoutes.length === 0) {
    resultsRoutesList.innerHTML = '<div class="results-route-item">Aucun tracé généré.</div>';
    return;
  }

  resultsRoutesList.innerHTML = generatedRoutes
    .map((route, index) => {
      const isSelected = index === selectedRouteIndex;
      const targetDistance = Number(targetDistanceInput.value) > 0
        ? Number(targetDistanceInput.value)
        : Number(route.distance || 0);
      const acceptedGapKm = getAcceptedGapKm(targetDistance);
      const distance = Number(route.distance || 0).toFixed(2);
      const gap = route.gap !== undefined && route.gap !== null
        ? Number(route.gap).toFixed(2)
        : '0.00';
      const coherenceLabel = Number(route.gap || 0) > acceptedGapKm
        ? 'Proche de la demande'
        : 'Cohérent';

      return `
        <div class="results-route-item ${isSelected ? 'selected' : ''}" data-route-index="${index}">
          <strong>Parcours ${index + 1}</strong><br>
          Distance : ${distance} km<br>
          Écart : ${gap} km<br>
          ${coherenceLabel}
        </div>
      `;
    })
    .join('');
}

homeStartBtn.addEventListener('click', () => {
  showScreen('create');
  setCreateStep(1);
});

homeSavedBtn.addEventListener('click', () => {
  showScreen('saved');
});

savedBackBtn.addEventListener('click', () => {
  showScreen('home');
});

stepStartOkBtn.addEventListener('click', () => {
  if (!startMarker) {
    status.textContent = 'Place un point de départ avant de continuer';
    return;
  }

  setCreateStep(2);
});

stepEndOkBtn.addEventListener('click', async () => {
  if (!endMarker) {
    status.textContent = 'Place un point d’arrivée avant de continuer';
    return;
  }

  const baseRoute = await drawSingleRoute();
  if (!baseRoute) {
    status.textContent = 'Impossible de calculer le tracé de base';
    return;
  }

  lastBaseDistanceKm = baseRoute.distance;
  mode = null;
  setCreateStep(4);
});

stepBaseContinueBtn.addEventListener('click', () => {
  if (!startMarker || !endMarker) {
    status.textContent = 'Départ et arrivée requis';
    return;
  }

  setCreateStep(4);
});

stepDistanceContinueBtn.addEventListener('click', () => {
  const targetDistance = Number(targetDistanceInput.value);
  if (!targetDistance || targetDistance <= 0) {
    status.textContent = 'Entre une distance cible valide';
    return;
  }

  setCreateStep(5);
});

targetDistanceBottom.addEventListener('input', () => {
  targetDistanceInput.value = targetDistanceBottom.value;
});

stepDistanceBottomOkBtn.addEventListener('click', () => {
  targetDistanceInput.value = targetDistanceBottom.value;
  const targetDistance = Number(targetDistanceInput.value);
  if (!targetDistance || targetDistance <= 0) {
    status.textContent = 'Entre une distance cible valide';
    return;
  }

  setCreateStep(5);
});

stepGenerateBtn.addEventListener('click', () => {
  generateMultipleRoutes();
});

resultsRoutesList.addEventListener('click', (event) => {
  const item = event.target.closest('[data-route-index]');
  if (!item) return;

  const index = Number(item.getAttribute('data-route-index'));
  const targetDistance = Number(targetDistanceInput.value);
  selectRoute(index, targetDistance || generatedRoutes[index]?.distance || 0);
  renderResultsRouteList();
});

resultsValidateBtn.addEventListener('click', () => {
  if (selectedRouteIndex === null || !generatedRoutes[selectedRouteIndex]) {
    status.textContent = 'Sélectionne un tracé';
    return;
  }

  focusSelectedRouteForResults();
  resultsBottomGroup.classList.add('hidden-control');
  resultsActionsGroup.classList.remove('hidden-control');
  status.textContent = `Tracé validé : Parcours ${selectedRouteIndex + 1}`;
});

resultsSaveBtn.addEventListener('click', () => {
  saveRouteBtn.click();
});

resultsRunBtn.addEventListener('click', () => {
  startRunBtn.click();
});

resultsExportBtn.addEventListener('click', () => {
  exportGpxBtn.click();
});

startBtn.addEventListener('click', () => {
  if (mapLocked) {
    status.textContent = 'Réinitialise pour modifier le départ';
    return;
  }

  mode = 'start';
  status.textContent = 'Clique sur la carte pour choisir le départ';
});

endBtn.addEventListener('click', () => {
  if (mapLocked) {
    status.textContent = 'Réinitialise pour modifier l’arrivée';
    return;
  }

  mode = 'end';
  status.textContent = 'Clique sur la carte pour choisir l’arrivée';
});

resetBtn.addEventListener('click', () => {
  clearRouteAndPoints();
  mode = null;
  mapLocked = false;
  selectedRouteIndex = null;
  generatedRoutes = [];
  status.textContent = 'Points supprimés';
});

detourBtn.addEventListener('click', () => {
  generateMultipleRoutes();
});

exportGpxBtn.addEventListener('click', exportGPX);
saveRouteBtn.addEventListener('click', saveSelectedRoute);
startRunBtn.addEventListener('click', startRunMode);
orientationBtn.addEventListener('click', toggleOrientationMode);
recenterBtn.addEventListener('click', recenterOnUser);
finishRunBtn.addEventListener('click', finishRun);
stopRunBtn.addEventListener('click', stopRunMode);
savedRoutesBtn.addEventListener('click', () => {
  savedRoutesPanel.classList.toggle('hidden');
  if (!savedRoutesPanel.classList.contains('hidden')) {
    renderSavedRoutes();
  }
});
requiredPointBtn.addEventListener('click', () => {
  if (mapLocked) {
    status.textContent = 'Réinitialise pour modifier les points obligatoires';
    return;
  }

  if (createStep !== 5) {
    status.textContent = 'Passe à l’étape des points obligatoires';
    return;
  }

  mode = 'required';
  status.textContent = 'Clique sur la carte pour ajouter un point obligatoire';
});
clearRequiredPointsBtn.addEventListener('click', () => {
  clearRequiredPoints();
  status.textContent = 'Points obligatoires supprimés';
});

showScreen('home');

map.on('click', function(e) {
  if (mapLocked) return;

  const { lat, lng } = e.latlng;

  if (mode === 'required') {
    const point = { lat, lng };
    requiredPoints.push(point);

    const marker = L.marker([lat, lng], {
      icon: createLabeledIcon(String(requiredPoints.length), 'orange')
    }).addTo(map);

    marker.bindPopup(`Point obligatoire ${requiredPoints.length}`);
    requiredPointMarkers.push(marker);
    refreshRequiredPointMarkerLabels();
    status.textContent = `Point obligatoire ajouté (${requiredPoints.length})`;
    return;
  }

  clearDetours();
  clearRoutes();

  if (mode === 'start') {
    if (startMarker) map.removeLayer(startMarker);
    startMarker = L.marker([lat, lng], {
      icon: createLabeledIcon('D', 'blue')
    }).addTo(map);
    startMarker.bindPopup('Départ').openPopup();
    status.textContent = 'Départ sélectionné';
  }

  if (mode === 'end') {
    if (endMarker) map.removeLayer(endMarker);
    endMarker = L.marker([lat, lng], {
      icon: createLabeledIcon('A', 'blue')
    }).addTo(map);
    endMarker.bindPopup('Arrivée').openPopup();
    status.textContent = 'Arrivée sélectionnée';
  }

  drawSingleRoute();
});

function clearRouteAndPoints() {
  if (startMarker) {
    map.removeLayer(startMarker);
    startMarker = null;
  }

  if (endMarker) {
    map.removeLayer(endMarker);
    endMarker = null;
  }

  clearDetours();
  clearRoutes();
  clearRequiredPoints();
}

function clearRequiredPoints() {
  requiredPointMarkers.forEach(marker => map.removeLayer(marker));
  requiredPointMarkers = [];
  requiredPoints = [];
  refreshRequiredPointMarkerLabels();
}

function refreshRequiredPointMarkerLabels() {
  requiredPointMarkers.forEach((marker, index) => {
    marker.setIcon(createLabeledIcon(String(index + 1), 'orange'));
  });
}

function createLabeledIcon(label, colorType) {
  const colorClass = colorType === 'orange' ? 'marker-label-orange' : 'marker-label-blue';

  return L.divIcon({
    className: 'marker-label-wrapper',
    html: `<div class="marker-label ${colorClass}">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14]
  });
}

function clearDetours() {
  detourMarkers.forEach(marker => map.removeLayer(marker));
  detourMarkers = [];
}

function clearRoutes() {
  routeLines.forEach(line => map.removeLayer(line));
  routeLines = [];
}

async function drawSingleRoute() {
  if (!startMarker || !endMarker) return null;

  const result = await calculateRoute([]);

  if (!result) return null;

  clearRoutes();

  const line = L.polyline(result.coords, {
    color: '#1d4ed8',
    weight: 5,
    opacity: 0.9
  }).addTo(map);

  routeLines.push(line);

  map.fitBounds(line.getBounds());
  status.textContent = `Trajet piéton direct : ${result.distance.toFixed(2)} km`;
  return result;
}

async function generateMultipleRoutes() {
  if (!startMarker || !endMarker) {
    status.textContent = 'Choisis un départ et une arrivée';
    return;
  }

  const targetDistance = Number(targetDistanceInput.value);

  if (!targetDistance || targetDistance <= 0) {
    status.textContent = 'Entre une distance cible';
    return;
  }

  clearDetours();
  clearRoutes();
  generatedRoutes = [];
  selectedRouteIndex = null;

  status.textContent = 'Calcul du trajet piéton de base...';

  const directRoute = await calculateRoute([]);

  if (!directRoute) {
    status.textContent = 'Impossible de calculer le trajet de base';
    return;
  }

  const realDirectDistance = directRoute.distance;

  if (targetDistance <= realDirectDistance + 0.2) {
    const line = L.polyline(directRoute.coords, {
      color: '#1d4ed8',
      weight: 6,
      opacity: 1
    }).addTo(map);

    routeLines.push(line);
    generatedRoutes = [directRoute];
    selectedRouteIndex = 0;
    mapLocked = true;

    map.fitBounds(line.getBounds());

    status.textContent =
      `Cible trop proche. Trajet sélectionné : ${realDirectDistance.toFixed(2)} km`;
    setCreateStep(6);
    return;
  }

  const extraNeeded = targetDistance - realDirectDistance;

  status.textContent = 'Génération et affinage des variantes...';

  const start = startMarker.getLatLng();
  const end = endMarker.getLatLng();

  const attempts = [];
  const totalAttempts = 35;

  for (let i = 0; i < totalAttempts; i++) {
    const candidate = await generateAdjustedCandidate(
      start,
      end,
      extraNeeded,
      targetDistance,
      i
    );

    if (candidate) {
      attempts.push(candidate);
    }
  }

  if (attempts.length === 0) {
    status.textContent = 'Aucun parcours généré';
    return;
  }

  const acceptedGapKm = getAcceptedGapKm(targetDistance);
  const coherentRoutes = attempts
    .filter((route) => route.gap <= acceptedGapKm)
    .sort((a, b) => a.qualityScore - b.qualityScore);
  const fallbackRoutes = attempts
    .slice()
    .sort((a, b) => a.qualityScore - b.qualityScore);

  if (coherentRoutes.length > 0) {
    generatedRoutes = coherentRoutes.slice(0, 3);
  } else {
    generatedRoutes = fallbackRoutes.slice(0, 3);
  }

  selectedRouteIndex = 0;
  mapLocked = true;

  displayGeneratedRoutes(targetDistance);
  setCreateStep(6);

  if (coherentRoutes.length === 0) {
    status.textContent = 'Aucun tracé parfaitement cohérent trouvé. Voici les tracés les plus proches.';
  }
}

function displayGeneratedRoutes(targetDistance, shouldFitBounds = true) {
  clearRoutes();
  clearDetours();

  const selected = generatedRoutes[selectedRouteIndex];
  if (!selected || !Array.isArray(selected.coords) || selected.coords.length === 0) {
    status.textContent = 'Aucun tracé sélectionné';
    return;
  }

  const line = L.polyline(selected.coords, {
    color: '#1e3a8a',
    weight: 7,
    opacity: 1
  }).addTo(map);

  line.on('click', () => {
    renderResultsRouteList();
  });

  const routeIndex = selectedRouteIndex + 1;
  const acceptedGapKm = getAcceptedGapKm(targetDistance);
  const gapValue = selected.gap ? selected.gap.toFixed(2) : '0.00';
  const coherenceLabel = selected.gap > acceptedGapKm
    ? 'Proche de la demande'
    : 'Cohérent';

  line.bindPopup(
    `Parcours ${routeIndex} : ${selected.distance.toFixed(2)} km<br>` +
    `Écart : ${gapValue} km<br>` +
    `${coherenceLabel}`
  );

  routeLines.push(line);

  if (Array.isArray(selected.detours)) {
    selected.detours.forEach((point, pointIndex) => {
      const marker = L.circleMarker([point.lat, point.lng], {
        radius: 5,
        color: '#1e3a8a',
        fillOpacity: 0.9
      }).addTo(map);

      marker.bindPopup(`Parcours ${routeIndex} - point ${pointIndex + 1}`);
      detourMarkers.push(marker);
    });
  }

  if (shouldFitBounds) {
    map.fitBounds(line.getBounds());
  }

  status.textContent =
    `Parcours sélectionné : ${selected.distance.toFixed(2)} km / cible ${targetDistance.toFixed(2)} km`;
}

function selectRoute(index, targetDistance) {
  selectedRouteIndex = index;
  displayGeneratedRoutes(targetDistance, false);
}

async function generateAdjustedCandidate(start, end, extraNeeded, targetDistance, variantIndex) {
  let scaleMultiplier = 1;
  let bestLocal = null;

  for (let step = 0; step < 4; step++) {
    const detours = generateShapeDetourPoints(
      start,
      end,
      extraNeeded,
      variantIndex,
      scaleMultiplier
    );

    const result = await calculateRoute(detours);

    if (!result) continue;

    const gap = Math.abs(result.distance - targetDistance);
    const qualityScore = getRouteQualityScore(result, targetDistance);

    if (!bestLocal || qualityScore < bestLocal.qualityScore) {
      bestLocal = {
        ...result,
        detours,
        gap,
        qualityScore
      };
    }

    if (result.distance < targetDistance) {
      scaleMultiplier *= 1.25;
    } else {
      scaleMultiplier *= 0.85;
    }
  }

  return bestLocal;
}

function getAcceptedGapKm(targetDistance) {
  const percentTolerance = targetDistance <= 5 ? 0.15 : 0.10;
  return Math.max(targetDistance * percentTolerance, 0.3);
}

function getBacktrackPenalty(coords) {
  if (!Array.isArray(coords) || coords.length < 20) {
    return 0;
  }

  let penalty = 0;

  for (let i = 0; i < coords.length; i += 5) {
    const [latA, lngA] = coords[i];

    for (let j = i + 20; j < coords.length; j += 5) {
      const [latB, lngB] = coords[j];
      const distance = getDistanceMeters(latA, lngA, latB, lngB);

      if (distance < 35) {
        penalty += 0.25;
      }
    }
  }

  return penalty;
}

function getRouteQualityScore(route, targetDistance) {
  if (!route || !Array.isArray(route.coords)) {
    return Infinity;
  }

  const gap = Math.abs(route.distance - targetDistance);
  const backtrackPenalty = getBacktrackPenalty(route.coords);

  return gap + backtrackPenalty;
}

async function calculateRoute(extraPoints = []) {
  if (!startMarker || !endMarker) return null;

  const start = startMarker.getLatLng();
  const end = endMarker.getLatLng();

  const coordinates = [
    [start.lng, start.lat],
    ...requiredPoints.map(p => [p.lng, p.lat]),
    ...extraPoints.map(p => [p.lng, p.lat]),
    [end.lng, end.lat]
  ];

  const url = 'https://api.openrouteservice.org/v2/directions/foot-walking/geojson';

  const body = { coordinates };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    const data = await response.json();

    if (!data.features || !data.features[0]) {
      console.error(data);
      return null;
    }

    const coords = data.features[0].geometry.coordinates.map(c => [c[1], c[0]]);
    const distance = data.features[0].properties.summary.distance / 1000;

    return { coords, distance };

  } catch (error) {
    console.error(error);
    return null;
  }
}

function generateShapeDetourPoints(start, end, extraNeededKm, variantIndex, scaleMultiplier = 1) {
  const shapeType = variantIndex % 5;
  const side = variantIndex % 2 === 0 ? 1 : -1;
  const strength = (0.8 + Math.floor(variantIndex / 5) * 0.35) * scaleMultiplier;

  if (shapeType === 0) {
    return generateArcShape(start, end, extraNeededKm, side, strength);
  }

  if (shapeType === 1) {
    return generateArcShape(start, end, extraNeededKm, -side, strength * 1.15);
  }

  if (shapeType === 2) {
    return generateLoopShape(start, end, extraNeededKm, side, strength);
  }

  if (shapeType === 3) {
    return generateSShape(start, end, extraNeededKm, side, strength);
  }

  return generateWideTriangleShape(start, end, extraNeededKm, side, strength);
}

function generateArcShape(start, end, extraNeededKm, side, strength) {
  const points = [];
  const count = extraNeededKm > 4 ? 5 : 4;
  const bearing = getBearing(start, end);

  const baseDistance = map.distance(start, end) / 1000;
  const offsetBase = Math.max(extraNeededKm * 0.45 * strength, 0.6);
  const maxOffset = Math.max(baseDistance * 2.5, 1.5);
  const offset = Math.min(offsetBase, maxOffset);

  for (let i = 1; i <= count; i++) {
    const progress = i / (count + 1);
    const base = interpolate(start, end, progress);
    const wave = Math.sin(progress * Math.PI);
    points.push(movePoint(base.lat, base.lng, offset * wave, bearing + side * Math.PI / 2));
  }

  return points;
}

function generateLoopShape(start, end, extraNeededKm, side, strength) {
  const bearing = getBearing(start, end);

  const baseDistance = map.distance(start, end) / 1000;
  const offset = Math.min(
    Math.max(extraNeededKm * 0.55 * strength, 0.8),
    Math.max(baseDistance * 2.8, 1.8)
  );

  const p1 = interpolate(start, end, 0.25);
  const p2 = interpolate(start, end, 0.5);
  const p3 = interpolate(start, end, 0.75);

  return [
    movePoint(p1.lat, p1.lng, offset * 0.7, bearing + side * Math.PI / 2),
    movePoint(p2.lat, p2.lng, offset * 1.1, bearing + side * Math.PI / 2),
    movePoint(p2.lat, p2.lng, offset * 0.7, bearing - side * Math.PI / 2),
    movePoint(p3.lat, p3.lng, offset * 0.5, bearing - side * Math.PI / 2)
  ];
}

function generateSShape(start, end, extraNeededKm, side, strength) {
  const bearing = getBearing(start, end);

  const baseDistance = map.distance(start, end) / 1000;
  const offset = Math.min(
    Math.max(extraNeededKm * 0.5 * strength, 0.7),
    Math.max(baseDistance * 2.4, 1.5)
  );

  const p1 = interpolate(start, end, 0.2);
  const p2 = interpolate(start, end, 0.4);
  const p3 = interpolate(start, end, 0.6);
  const p4 = interpolate(start, end, 0.8);

  return [
    movePoint(p1.lat, p1.lng, offset * 0.6, bearing + side * Math.PI / 2),
    movePoint(p2.lat, p2.lng, offset, bearing + side * Math.PI / 2),
    movePoint(p3.lat, p3.lng, offset, bearing - side * Math.PI / 2),
    movePoint(p4.lat, p4.lng, offset * 0.6, bearing - side * Math.PI / 2)
  ];
}

function generateWideTriangleShape(start, end, extraNeededKm, side, strength) {
  const bearing = getBearing(start, end);

  const baseDistance = map.distance(start, end) / 1000;
  const offset = Math.min(
    Math.max(extraNeededKm * 0.75 * strength, 1),
    Math.max(baseDistance * 3, 2)
  );

  const p1 = interpolate(start, end, 0.35);
  const p2 = interpolate(start, end, 0.65);

  return [
    movePoint(p1.lat, p1.lng, offset, bearing + side * Math.PI / 2),
    movePoint(p2.lat, p2.lng, offset, bearing + side * Math.PI / 2)
  ];
}

function interpolate(start, end, progress) {
  return {
    lat: start.lat + (end.lat - start.lat) * progress,
    lng: start.lng + (end.lng - start.lng) * progress
  };
}

function getBearing(start, end) {
  const lat1 = start.lat * Math.PI / 180;
  const lat2 = end.lat * Math.PI / 180;
  const dLng = (end.lng - start.lng) * Math.PI / 180;

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return Math.atan2(y, x);
}

function movePoint(lat, lng, distanceKm, angleRad) {
  const R = 6371;

  const dLat = (distanceKm / R) * Math.cos(angleRad);
  const dLng = (distanceKm / R) * Math.sin(angleRad) / Math.cos(lat * Math.PI / 180);

  return {
    lat: lat + dLat * 180 / Math.PI,
    lng: lng + dLng * 180 / Math.PI
  };
}

function exportGPX() {
  if (selectedRouteIndex === null || !generatedRoutes[selectedRouteIndex]) {
    status.textContent = 'Sélectionne un parcours à exporter';
    return;
  }

  const selected = generatedRoutes[selectedRouteIndex];

  if (!selected.coords || selected.coords.length === 0) {
    status.textContent = 'Aucune coordonnée à exporter';
    return;
  }

  const targetDistance = Number(targetDistanceInput.value);
  const fileDistance = targetDistance > 0
    ? targetDistance.toFixed(1).replace(/\.0$/, '')
    : selected.distance.toFixed(1).replace(/\.0$/, '');

  const gpxPoints = selected.coords
    .map(([lat, lng]) => `    <trkpt lat="${lat}" lon="${lng}"></trkpt>`)
    .join('\n');

  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Run Route" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>Run Route ${fileDistance}km</name>
    <trkseg>
${gpxPoints}
    </trkseg>
  </trk>
</gpx>`;

  const blob = new Blob([gpx], { type: 'application/gpx+xml' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = `run-route-${fileDistance}km.gpx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  status.textContent = `GPX exporté : ${link.download}`;
}

function saveSelectedRoute() {
  if (selectedRouteIndex === null || !generatedRoutes[selectedRouteIndex]) {
    status.textContent = 'Sélectionne un parcours à enregistrer';
    return;
  }

  const selected = generatedRoutes[selectedRouteIndex];
  const existing = localStorage.getItem('savedRoutes');
  const savedRoutes = existing ? JSON.parse(existing) : [];

  const alreadySaved = savedRoutes.some((route) =>
    areRouteCoordsEqual(route.coords, selected.coords)
  );

  if (alreadySaved) {
    status.textContent = 'Déjà enregistré';
    return;
  }

  const nameInput = prompt('Nom du parcours ?');
  if (nameInput === null || nameInput.trim() === '') {
    return;
  }

  const saved = saveSelectedRouteWithName(nameInput.trim());
  if (!saved) {
    status.textContent = 'Déjà enregistré';
    return;
  }

  status.textContent = 'Parcours enregistré';
}

function saveSelectedRouteWithName(name) {
  if (selectedRouteIndex === null || !generatedRoutes[selectedRouteIndex]) {
    return false;
  }

  const selected = generatedRoutes[selectedRouteIndex];
  const targetDistance = Number(targetDistanceInput.value);
  const existing = localStorage.getItem('savedRoutes');
  const savedRoutes = existing ? JSON.parse(existing) : [];

  const alreadySaved = savedRoutes.some((route) =>
    areRouteCoordsEqual(route.coords, selected.coords)
  );

  if (alreadySaved) {
    return false;
  }

  const routeToSave = {
    id: Date.now().toString(),
    name,
    coords: selected.coords,
    distance: selected.distance,
    date: new Date().toISOString(),
    targetDistance: targetDistance > 0 ? targetDistance : null,
    startPoint: startMarker ? { lat: startMarker.getLatLng().lat, lng: startMarker.getLatLng().lng } : null,
    endPoint: endMarker ? { lat: endMarker.getLatLng().lat, lng: endMarker.getLatLng().lng } : null,
    requiredPoints: requiredPoints.map((point) => ({ lat: point.lat, lng: point.lng }))
  };

  savedRoutes.push(routeToSave);
  localStorage.setItem('savedRoutes', JSON.stringify(savedRoutes));
  return true;
}

function areRouteCoordsEqual(coordsA, coordsB) {
  if (!Array.isArray(coordsA) || !Array.isArray(coordsB)) {
    return false;
  }

  if (coordsA.length !== coordsB.length) {
    return false;
  }

  for (let i = 0; i < coordsA.length; i++) {
    const pointA = coordsA[i];
    const pointB = coordsB[i];

    if (!pointA || !pointB || pointA[0] !== pointB[0] || pointA[1] !== pointB[1]) {
      return false;
    }
  }

  return true;
}

function getSavedRoutes() {
  const existing = localStorage.getItem('savedRoutes');
  return existing ? JSON.parse(existing) : [];
}

function renderSavedRoutes() {
  const savedRoutes = getSavedRoutes();

  if (savedRoutes.length === 0) {
    savedRoutesList.innerHTML = '<p>Aucun parcours sauvegardé.</p>';
    return;
  }

  savedRoutesList.innerHTML = savedRoutes
    .map((route, index) => {
      const name = route.name && route.name.trim() !== ''
        ? route.name
        : `Parcours ${index + 1}`;
      const distance = Number(route.distance || 0).toFixed(2);
      const target = route.targetDistance
        ? `${Number(route.targetDistance).toFixed(2)} km`
        : 'N/A';
      const date = route.date
        ? new Date(route.date).toLocaleString('fr-FR')
        : 'Date inconnue';

      return `
        <div class="saved-route-item">
          <h4 class="saved-route-title">${name}</h4>
          <div class="saved-route-meta">
            Distance : ${distance} km<br>
            Cible : ${target}<br>
            Date : ${date}
          </div>
          <div class="saved-route-actions">
            <button class="btn-load" data-load-index="${index}">Charger</button>
            <button class="btn-delete" data-delete-index="${index}">Supprimer</button>
          </div>
        </div>
      `;
    })
    .join('');
}

savedRoutesList.addEventListener('click', (event) => {
  const loadIndex = event.target.getAttribute('data-load-index');
  const deleteIndex = event.target.getAttribute('data-delete-index');

  if (loadIndex !== null) {
    loadSavedRoute(Number(loadIndex));
  }

  if (deleteIndex !== null) {
    deleteSavedRoute(Number(deleteIndex));
  }
});

function loadSavedRoute(index) {
  const savedRoutes = getSavedRoutes();
  const route = savedRoutes[index];

  if (!route || !route.coords || route.coords.length === 0) {
    status.textContent = 'Parcours sauvegardé invalide';
    return;
  }

  clearRoutes();
  clearDetours();
  clearRequiredPoints();

  if (startMarker) {
    map.removeLayer(startMarker);
    startMarker = null;
  }

  if (endMarker) {
    map.removeLayer(endMarker);
    endMarker = null;
  }

  if (route.startPoint && typeof route.startPoint.lat === 'number' && typeof route.startPoint.lng === 'number') {
    startMarker = L.marker([route.startPoint.lat, route.startPoint.lng], {
      icon: createLabeledIcon('D', 'blue')
    }).addTo(map);
    startMarker.bindPopup('Départ');
  }

  if (route.endPoint && typeof route.endPoint.lat === 'number' && typeof route.endPoint.lng === 'number') {
    endMarker = L.marker([route.endPoint.lat, route.endPoint.lng], {
      icon: createLabeledIcon('A', 'blue')
    }).addTo(map);
    endMarker.bindPopup('Arrivée');
  }

  if (Array.isArray(route.requiredPoints)) {
    requiredPoints = route.requiredPoints
      .filter((point) => point && typeof point.lat === 'number' && typeof point.lng === 'number')
      .map((point) => ({ lat: point.lat, lng: point.lng }));

    requiredPoints.forEach((point, pointIndex) => {
      const marker = L.marker([point.lat, point.lng], {
        icon: createLabeledIcon(String(pointIndex + 1), 'orange')
      }).addTo(map);
      marker.bindPopup(`Point obligatoire ${pointIndex + 1}`);
      requiredPointMarkers.push(marker);
    });
  }

  const loadedRoute = {
    coords: route.coords,
    distance: route.distance,
    detours: [],
    gap: 0
  };

  generatedRoutes = [loadedRoute];
  selectedRouteIndex = 0;
  mapLocked = true;

  displayGeneratedRoutes(
    route.targetDistance && Number(route.targetDistance) > 0
      ? Number(route.targetDistance)
      : Number(route.distance)
  );

  showScreen('create');
  setCreateStep(6);
  status.textContent = 'Parcours chargé';
}

function deleteSavedRoute(index) {
  const savedRoutes = getSavedRoutes();

  if (index < 0 || index >= savedRoutes.length) {
    return;
  }

  const confirmed = confirm('Êtes-vous sûr de supprimer ce tracé ?');
  if (!confirmed) {
    return;
  }

  savedRoutes.splice(index, 1);
  localStorage.setItem('savedRoutes', JSON.stringify(savedRoutes));
  renderSavedRoutes();
  status.textContent = 'Parcours supprimé';
}

function setRunControls(isRunning) {
  if (!runBottomBar) {
    return;
  }

  if (isRunning) {
    controls.classList.add('hidden-control');
    createBottomPanel.classList.remove('active');
    savedRoutesPanel.classList.add('hidden');
    runBottomBar.classList.remove('hidden-control');
    orientationBtn.classList.remove('hidden-control');
    recenterBtn.classList.remove('hidden-control');
    finishRunBtn.classList.remove('hidden-control');
    return;
  }

  controls.classList.remove('hidden-control');
  runBottomBar.classList.add('hidden-control');
  orientationBtn.classList.add('hidden-control');
  recenterBtn.classList.add('hidden-control');
  finishRunBtn.classList.add('hidden-control');
  stopRunBtn.classList.add('hidden-control');
}

function recenterOnUser() {
  if (!userMarker) {
    status.textContent = 'Position utilisateur indisponible';
    return;
  }

  map.setView(userMarker.getLatLng(), 17);
}

function finishRun() {
  const shouldFinish = confirm('Terminer la course ?');
  if (!shouldFinish) {
    return;
  }

  if (selectedRouteIndex !== null && generatedRoutes[selectedRouteIndex]) {
    const selected = generatedRoutes[selectedRouteIndex];
    const savedRoutes = getSavedRoutes();
    const alreadySaved = savedRoutes.some((route) =>
      areRouteCoordsEqual(route.coords, selected.coords)
    );

    if (!alreadySaved) {
      const shouldSave = confirm('Voulez-vous enregistrer ce parcours ?');
      if (shouldSave) {
        const nameInput = prompt('Nom du parcours ?');
        if (nameInput && nameInput.trim() !== '') {
          saveSelectedRouteWithName(nameInput.trim());
        }
      }
    }
  }

  stopRunMode();
  showScreen('home');
}

function focusSelectedRouteForRun() {
  const selectedRoute = generatedRoutes[selectedRouteIndex];
  if (!selectedRoute || !selectedRoute.coords || selectedRoute.coords.length === 0) {
    return;
  }

  clearRoutes();
  clearDetours();

  const selectedLine = L.polyline(selectedRoute.coords, {
    color: '#1e3a8a',
    weight: 7,
    opacity: 1
  }).addTo(map);

  routeLines.push(selectedLine);
}

function focusSelectedRouteForResults() {
  const selectedRoute = generatedRoutes[selectedRouteIndex];
  if (!selectedRoute || !selectedRoute.coords || selectedRoute.coords.length === 0) {
    return;
  }

  clearRoutes();
  clearDetours();

  const selectedLine = L.polyline(selectedRoute.coords, {
    color: '#1e3a8a',
    weight: 7,
    opacity: 1
  }).addTo(map);

  routeLines.push(selectedLine);
}

function startRunMode() {
  if (selectedRouteIndex === null || !generatedRoutes[selectedRouteIndex]) {
    status.textContent = 'Sélectionne un parcours à lancer';
    return;
  }

  if (!('geolocation' in navigator)) {
    status.textContent = 'Géolocalisation non disponible';
    return;
  }

  focusSelectedRouteForRun();

  isRunMode = true;
  wasOffRoute = false;
  lastRejoinRequestPosition = null;
  isRejoinRequestInFlight = false;
  clearRejoinLine();
  savedRoutesPanel.classList.add('hidden');
  setRunControls(true);
  status.textContent = 'Recherche position GPS...';

  runWatchId = navigator.geolocation.watchPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;

      if (!userMarker) {
        userMarker = L.circleMarker([lat, lng], { radius: 8 }).addTo(map);
        userMarker.bindPopup('Moi');
      } else {
        userMarker.setLatLng([lat, lng]);
      }

      map.setView([lat, lng], 17);

      const selectedRoute = generatedRoutes[selectedRouteIndex];

      if (!selectedRoute || !selectedRoute.coords || selectedRoute.coords.length === 0) {
        status.textContent = 'Aucun tracé actif pour le suivi';
        return;
      }

      const minDistanceMeters = getMinDistanceToRouteMeters(lat, lng, selectedRoute.coords);
      updateOffRouteStatus(minDistanceMeters);
      updateRejoinRouteIfNeeded(lat, lng, selectedRoute, minDistanceMeters);
    },
    (error) => {
      status.textContent = `Erreur GPS (${error.code}) : ${error.message}`;
      stopRunMode();
    },
    {
      enableHighAccuracy: true,
      maximumAge: 2000,
      timeout: 10000
    }
  );
}

function stopRunMode() {
  disableOrientationMode();

  if (runWatchId !== null) {
    navigator.geolocation.clearWatch(runWatchId);
    runWatchId = null;
  }

  isRunMode = false;
  wasOffRoute = false;
  lastRejoinRequestPosition = null;
  isRejoinRequestInFlight = false;
  clearRejoinLine();
  setRunControls(false);
  status.textContent = 'Mode course arrêté';
}

function getDistanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) *
      Math.cos(lat2 * toRad) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function getMinDistanceToRouteMeters(userLat, userLng, routeCoords) {
  let minDistance = Infinity;

  routeCoords.forEach(([lat, lng]) => {
    const distance = getDistanceMeters(userLat, userLng, lat, lng);
    if (distance < minDistance) {
      minDistance = distance;
    }
  });

  return minDistance;
}

function updateOffRouteStatus(minDistanceMeters) {
  if (minDistanceMeters <= OFF_ROUTE_THRESHOLD_METERS) {
    status.textContent = 'Sur le tracé';
    wasOffRoute = false;
    return;
  }

  status.textContent = `Hors parcours : ${Math.round(minDistanceMeters)} m`;

  if (!wasOffRoute && typeof navigator.vibrate === 'function') {
    navigator.vibrate(120);
  }

  wasOffRoute = true;
}

function getClosestRoutePoint(userLat, userLng, routeCoords) {
  let closestPoint = null;
  let minDistance = Infinity;

  routeCoords.forEach(([lat, lng]) => {
    const distance = getDistanceMeters(userLat, userLng, lat, lng);
    if (distance < minDistance) {
      minDistance = distance;
      closestPoint = { lat, lng };
    }
  });

  return { closestPoint, minDistance };
}

function clearRejoinLine() {
  if (rejoinLine) {
    map.removeLayer(rejoinLine);
    rejoinLine = null;
  }
}

function drawTemporaryRejoinLine(start, end) {
  if (rejoinLine) {
    map.removeLayer(rejoinLine);
  }

  rejoinLine = L.polyline(
    [
      [start.lat, start.lng],
      [end.lat, end.lng]
    ],
    {
      color: '#f97316',
      weight: 4,
      opacity: 0.65,
      dashArray: '6, 8'
    }
  ).addTo(map);
}

async function calculateRejoinRoute(start, end) {
  const url = 'https://api.openrouteservice.org/v2/directions/foot-walking/geojson';
  const body = {
    coordinates: [
      [start.lng, start.lat],
      [end.lng, end.lat]
    ]
  };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    const data = await response.json();

    if (!data.features || !data.features[0]) {
      return null;
    }

    return data.features[0].geometry.coordinates.map(c => [c[1], c[0]]);
  } catch (error) {
    return null;
  }
}

async function updateRejoinRouteIfNeeded(userLat, userLng, selectedRoute, minDistanceMeters) {
  if (minDistanceMeters <= OFF_ROUTE_THRESHOLD_METERS) {
    clearRejoinLine();
    lastRejoinRequestPosition = null;
    return;
  }

  if (isRejoinRequestInFlight) {
    return;
  }

  if (lastRejoinRequestPosition) {
    const movedDistance = getDistanceMeters(
      userLat,
      userLng,
      lastRejoinRequestPosition.lat,
      lastRejoinRequestPosition.lng
    );

    if (movedDistance < REJOIN_RECALC_METERS) {
      return;
    }
  }

  const { closestPoint } = getClosestRoutePoint(userLat, userLng, selectedRoute.coords);
  if (!closestPoint) {
    return;
  }

  drawTemporaryRejoinLine(
    { lat: userLat, lng: userLng },
    closestPoint
  );

  isRejoinRequestInFlight = true;

  const rejoinCoords = await calculateRejoinRoute(
    { lat: userLat, lng: userLng },
    closestPoint
  );

  isRejoinRequestInFlight = false;

  if (!rejoinCoords || rejoinCoords.length === 0) {
    return;
  }

  if (rejoinLine) {
    map.removeLayer(rejoinLine);
  }

  rejoinLine = L.polyline(rejoinCoords, {
    color: '#f97316',
    weight: 5,
    opacity: 0.95
  }).addTo(map);

  lastRejoinRequestPosition = { lat: userLat, lng: userLng };
}

async function toggleOrientationMode() {
  if (isOrientationMode) {
    disableOrientationMode();
    status.textContent = 'Orientation désactivée';
    return;
  }

  if (!window.DeviceOrientationEvent) {
    status.textContent = 'Orientation non disponible sur cet appareil';
    return;
  }

  if (typeof DeviceOrientationEvent.requestPermission === 'function') {
    try {
      const permission = await DeviceOrientationEvent.requestPermission();
      if (permission !== 'granted') {
        status.textContent = 'Permission orientation refusée';
        return;
      }
    } catch (error) {
      status.textContent = 'Permission orientation impossible';
      return;
    }
  }

  orientationListener = (event) => {
    let heading = null;

    if (typeof event.webkitCompassHeading === 'number') {
      heading = event.webkitCompassHeading;
    } else if (typeof event.alpha === 'number') {
      heading = 360 - event.alpha;
    }

    if (heading === null) {
      return;
    }

    map.setBearing(-heading);
  };

  window.addEventListener('deviceorientation', orientationListener, true);
  isOrientationMode = true;
  orientationBtn.textContent = '🧭 ON';
  status.textContent = 'Orientation activée';
}

function disableOrientationMode() {
  if (orientationListener) {
    window.removeEventListener('deviceorientation', orientationListener, true);
    orientationListener = null;
  }

  map.setBearing(0);
  isOrientationMode = false;
  orientationBtn.textContent = '🧭';
}

// GPS
if ('geolocation' in navigator) {
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;

      const shouldAutoCenterOnInitialPosition =
        !startMarker &&
        !endMarker &&
        generatedRoutes.length === 0 &&
        !mapLocked &&
        !isRunMode;

      if (shouldAutoCenterOnInitialPosition) {
        map.setView([lat, lng], 15);
      }

      userMarker = L.circleMarker([lat, lng], { radius: 8 }).addTo(map);
      userMarker.bindPopup('Moi').openPopup();

      status.textContent = 'Position trouvée';
    },
    () => {
      status.textContent = 'Position non disponible';
    }
  );
}
