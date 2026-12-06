(() => {
  const routes = window.BUS_ROUTES || [];
  const school = window.BUS_SCHOOL;
  const buttonsEl = document.querySelector("#routeButtons");
  const routeSearch = document.querySelector("#routeSearch");
  const searchStatus = document.querySelector("#routeSearchStatus");
  const summaryEl = document.querySelector("#routeSummary");
  const stopListEl = document.querySelector("#stopList");
  const stopCountEl = document.querySelector("#stopCount");
  const mapContainer = document.querySelector("#map");
  const mapStatusEl = document.querySelector("#mapStatus");
  const legendLineEl = document.querySelector("#legendLine");
  const legendTextEl = document.querySelector("#legendText");
  const fitMapButton = document.querySelector("#fitMap");
  const decreaseFontButton = document.querySelector("#decreaseFont");
  const increaseFontButton = document.querySelector("#increaseFont");
  const fontSizeOutput = document.querySelector("#fontSize");
  let selectedId = routes[0]?.id;
  let map;
  let mapReady = false;
  let overlays = [];
  let fontSize = 110;

  function setFontSize(size) {
    fontSize = size;
    document.documentElement.style.fontSize = `${size}%`;
    document.documentElement.classList.toggle("large-text", size >= 150);
    fontSizeOutput.textContent = `${size}%`;
    decreaseFontButton.disabled = size === 90;
    increaseFontButton.disabled = size === 200;
  }

  decreaseFontButton.addEventListener("click", () => setFontSize(fontSize - 10));
  increaseFontButton.addEventListener("click", () => setFontSize(fontSize + 10));
  setFontSize(fontSize);

  const esc = value => String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  const normalizeSearch = value => value.toLowerCase().replace(/\s+/g, "");
  const hasCoordinates = stop => Number.isFinite(stop.lat) && Number.isFinite(stop.lng);

  function renderRouteButtons() {
    const query = normalizeSearch(routeSearch.value);
    const matches = routes.flatMap(route => {
      const stops = query ? route.stops.filter(stop => normalizeSearch(stop.name).includes(query)) : [];
      return !query || normalizeSearch(route.name).includes(query) || stops.length ? [{ route, stops }] : [];
    });
    buttonsEl.classList.toggle("search-results", Boolean(query));
    searchStatus.hidden = !query;
    searchStatus.textContent = matches.length ? `${matches.length}개 노선 찾음` : "일치하는 노선이나 정류장이 없습니다.";
    buttonsEl.innerHTML = matches.map(({ route, stops }) => `
      <button class="route-button ${route.id === selectedId ? "active" : ""}" type="button"
        data-route="${route.id}" aria-pressed="${route.id === selectedId}" style="--route-color:${route.color}">
        <span class="route-dot"></span><span>${esc(route.name)}</span>
        ${stops.length ? `<span class="matching-stops">${stops.map(stop => esc(stop.name)).join(" · ")}</span>` : ""}
      </button>`).join("");
    buttonsEl.querySelectorAll("button").forEach(button => {
      button.addEventListener("click", () => selectRoute(Number(button.dataset.route)));
    });
  }

  function renderSelectedRoute() {
    const route = routes.find(item => item.id === selectedId);
    if (!route) return;
    const firstTime = route.stops[0]?.time ?? "--:--";
    summaryEl.innerHTML = `
      <div class="summary-route" style="--route-color:${route.color}"><span class="summary-route-dot"></span>${esc(route.name)} 노선</div>
      <div class="summary-stats"><span><b>${route.stops.length + 1}</b>개 정류장</span><i></i><span><b>${firstTime}</b> 첫 출발</span><i></i><span><b>07:35</b> 학교 도착</span></div>
      <a class="naver-search" href="https://map.naver.com/p/search/${encodeURIComponent(route.stops[0]?.name || "한영외국어고등학교")}" target="_blank" rel="noopener noreferrer">첫 정류장 지도에서 찾기 ↗</a>`;
    stopCountEl.textContent = `${route.stops.length}개 정류장`;
    stopListEl.innerHTML = route.stops.map((stop, index) => `
      <li class="stop-item ${hasCoordinates(stop) ? "has-coordinate" : "no-coordinate"}" style="--route-color:${route.color}">
        <span class="stop-index">${String(index + 1).padStart(2, "0")}</span>
        <span class="stop-rail" aria-hidden="true"><i></i></span>
        <span class="stop-name">${esc(stop.name)}${stop.note ? ` <span class="stop-note">${esc(stop.note)}</span>` : ""}</span>
        <time>${esc(stop.time)}</time>
      </li>`).join("");
    legendLineEl.style.backgroundColor = route.color;
    legendTextEl.textContent = `${route.name} 노선`;
    renderMapOverlays(route);
  }

  function clearOverlays() {
    overlays.forEach(overlay => {
      if (typeof overlay.close === "function") overlay.close();
      else overlay.setMap(null);
    });
    overlays = [];
  }

  function makeMarker(position, label, color, number, stop) {
    const isSchool = !stop;
    const coordinateReference = stop?.arsId ? `${stop.referenceStop} (${stop.arsId})` : stop?.referenceStop;
    const marker = new naver.maps.Marker({
      map,
      position,
      title: label,
      icon: {
        content: isSchool
          ? `<div class="school-pin" title="${esc(label)}"><span>校</span></div>`
          : `<div class="stop-pin" style="--pin-color:${color}" title="${esc(label)}"><span>${number}</span></div>`,
        anchor: new naver.maps.Point(isSchool ? 16 : 12, isSchool ? 34 : 12)
      },
      zIndex: isSchool ? 100 : 10
    });
    const info = new naver.maps.InfoWindow({
      content: `<div class="map-info"><strong>${esc(label)}</strong>${isSchool ? "" : `<span>추정 위치 · ${esc(coordinateReference)}</span>${stop.locationNote ? `<span>${esc(stop.locationNote)}</span>` : ""}`}</div>`,
      borderWidth: 0,
      disableAnchor: false,
      pixelOffset: new naver.maps.Point(0, -4)
    });
    naver.maps.Event.addListener(marker, "click", () => info.open(map, marker));
    overlays.push(marker, info);
  }

  function renderMapOverlays(route) {
    if (!mapReady) return;
    clearOverlays();
    const points = route.stops.map(stop => hasCoordinates(stop) ? new naver.maps.LatLng(stop.lat, stop.lng) : null);
    const mappedCount = points.filter(Boolean).length;
    const schoolPoint = new naver.maps.LatLng(school.lat, school.lng);
    route.stops.forEach((stop, index) => {
      if (points[index]) makeMarker(points[index], `${index + 1}. ${stop.name} · ${stop.time}`, route.color, index + 1, stop);
    });
    makeMarker(schoolPoint, school.name, route.color);
    const path = [...points, schoolPoint];
    path.forEach((point, index) => {
      const previous = path[index - 1];
      if (!point || !previous) return;
      overlays.push(new naver.maps.Polyline({
        map,
        path: [previous, point],
        strokeColor: route.color,
        strokeOpacity: 0.88,
        strokeWeight: 3,
        strokeStyle: "shortdash",
        strokeLineCap: "round",
        strokeLineJoin: "round"
      }));
    });
    mapStatusEl.classList.toggle("hidden", mappedCount > 0);
    if (!mappedCount) {
      mapStatusEl.innerHTML = `<span class="status-icon">⌖</span><strong>정류장 좌표가 아직 등록되지 않았습니다</strong><span>학교 위치와 ${esc(route.name)}의 정류장 목록을 확인할 수 있습니다.</span>`;
    }
    legendTextEl.textContent = `${route.name} 추정 위치 ${mappedCount}/${route.stops.length}`;
    fitBounds(route);
  }

  function fitBounds(route) {
    if (!mapReady) return;
    const coords = route.stops.filter(hasCoordinates);
    const positions = [...coords.map(stop => new naver.maps.LatLng(stop.lat, stop.lng)), new naver.maps.LatLng(school.lat, school.lng)];
    if (positions.length === 1) {
      map.setCenter(positions[0]);
      map.setZoom(12);
      return;
    }
    const bounds = new naver.maps.LatLngBounds(positions[0], positions[0]);
    positions.forEach(position => bounds.extend(position));
    const padding = Math.min(52, Math.floor(mapContainer.clientWidth / 8));
    map.fitBounds(bounds, { top: padding, right: padding, bottom: padding, left: padding });
  }

  function selectRoute(id) {
    selectedId = id;
    buttonsEl.querySelectorAll("button").forEach(button => {
      const active = Number(button.dataset.route) === id;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    renderSelectedRoute();
  }

  function initializeMap() {
    if (!window.BUS_MAP_CONFIG?.naverMapClientId) {
      mapStatusEl.innerHTML = `<span class="status-icon">⌖</span><strong>지도 API 인증키를 입력해 주세요</strong><span>config.js에 NAVER Maps Web Dynamic Map Client ID를 설정하면 지도가 표시됩니다.</span>`;
      mapStatusEl.classList.remove("hidden");
      return;
    }
    const script = document.createElement("script");
    script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(window.BUS_MAP_CONFIG.naverMapClientId)}`;
    script.async = true;
    script.onload = () => {
      map = new naver.maps.Map(mapContainer, {
        center: new naver.maps.LatLng(school.lat, school.lng),
        zoom: 12,
        minZoom: 8,
        zoomControl: true,
        zoomControlOptions: { position: naver.maps.Position.TOP_RIGHT },
        mapDataControl: false,
        logoControl: true
      });
      mapReady = true;
      renderSelectedRoute();
      const mapResizeObserver = new ResizeObserver(() => {
        if (!mapContainer.clientWidth || !mapContainer.clientHeight) return;
        map.autoResize();
        const route = routes.find(item => item.id === selectedId);
        if (route) fitBounds(route);
      });
      mapResizeObserver.observe(mapContainer.parentElement);
    };
    script.onerror = () => {
      mapStatusEl.innerHTML = `<span class="status-icon">!</span><strong>지도를 불러오지 못했습니다</strong><span>Client ID와 NAVER Cloud 등록 도메인을 확인해 주세요.</span>`;
      mapStatusEl.classList.remove("hidden");
    };
    document.head.appendChild(script);
  }

  fitMapButton.addEventListener("click", () => {
    const route = routes.find(item => item.id === selectedId);
    if (route && mapReady) fitBounds(route);
  });

  routeSearch.addEventListener("input", renderRouteButtons);
  routeSearch.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing) return;
    const query = normalizeSearch(routeSearch.value);
    if (!query) return;
    const exact = routes.find(route => normalizeSearch(route.name) === query || String(route.id) === query);
    if (exact) selectRoute(exact.id);
    else buttonsEl.querySelector("button")?.click();
  });
  renderRouteButtons();
  renderSelectedRoute();
  initializeMap();
})();
