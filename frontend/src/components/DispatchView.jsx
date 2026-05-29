import { useEffect, useMemo, useRef, useState } from "react";
import { computeDispatchRouteApi } from "../api/api";
import Icon from "./ui/Icon";
import Badge from "./ui/Badge";
import { classNames } from "./ui/classNames";
import ShellCard from "./ui/ShellCard";
import ResizableSplit from "./ui/ResizableSplit";
import { industryConfig } from "../config/industry";
import { normalizeText } from "../utils/text";

function googleMapsSearchUrl(address) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    address,
  )}`;
}

function googleMapsEmbedUrl(address) {
  return `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`;
}

function googleMapsRouteUrl(jobs, routeStartAddress = "") {
  const stops = jobs.map((job) => job.address).filter(Boolean);
  const origin = routeStartAddress || stops.shift();

  if (!origin) {
    return "https://www.google.com/maps";
  }

  if (!stops.length) {
    return googleMapsSearchUrl(origin);
  }

  const destination = stops.pop();
  const params = new URLSearchParams({
    api: "1",
    origin,
    destination,
    travelmode: "driving",
  });

  if (stops.length) {
    params.set("waypoints", stops.join("|"));
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

const GOOGLE_MAPS_BROWSER_KEY =
  import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY || import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
const GOOGLE_MAPS_MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "";
let googleMapsScriptPromise;

function loadGoogleMapsScript() {
  if (!GOOGLE_MAPS_BROWSER_KEY || typeof window === "undefined") {
    return Promise.reject(new Error("Google Maps browser key is not configured"));
  }

  if (window.google?.maps) {
    return Promise.resolve(window.google.maps);
  }

  if (!googleMapsScriptPromise) {
    googleMapsScriptPromise = new Promise((resolve, reject) => {
      const existing = document.getElementById("google-maps-js");

      if (existing) {
        existing.addEventListener("load", () => resolve(window.google.maps), { once: true });
        existing.addEventListener("error", () => reject(new Error("Google Maps failed to load")), { once: true });
        return;
      }

      const script = document.createElement("script");
      script.id = "google-maps-js";
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_BROWSER_KEY)}&libraries=marker`;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(window.google.maps);
      script.onerror = () => reject(new Error("Google Maps failed to load"));
      document.head.appendChild(script);
    });
  }

  return googleMapsScriptPromise;
}

function decodeGooglePolyline(encoded = "") {
  let index = 0;
  let lat = 0;
  let lng = 0;
  const coordinates = [];

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    lat += result & 1 ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    lng += result & 1 ? ~(result >> 1) : result >> 1;
    coordinates.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }

  return coordinates;
}

function DispatchMap({
  mapMode,
  mapEmbedUrl,
  routeStops,
  activeRouteStartAddress,
  routeData,
  routeLoading,
  routeError,
}) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef([]);
  const polylineRef = useRef(null);
  const [mapsReady, setMapsReady] = useState(false);
  const [mapError, setMapError] = useState("");

  useEffect(() => {
    let cancelled = false;

    loadGoogleMapsScript()
      .then(() => {
        if (!cancelled) {
          setMapsReady(true);
          setMapError("");
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setMapError(error.message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!mapsReady || !mapRef.current || !window.google?.maps) return;

    const googleMaps = window.google.maps;
    const map =
      mapInstanceRef.current ||
      new googleMaps.Map(mapRef.current, {
        center: { lat: 32.7157, lng: -117.1611 },
        zoom: 11,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        ...(GOOGLE_MAPS_MAP_ID ? { mapId: GOOGLE_MAPS_MAP_ID } : {}),
      });

    mapInstanceRef.current = map;
    markersRef.current.forEach((marker) => {
      if (typeof marker.setMap === "function") {
        marker.setMap(null);
      } else {
        marker.map = null;
      }
    });
    markersRef.current = [];

    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }

    const geocoder = new googleMaps.Geocoder();
    const bounds = new googleMaps.LatLngBounds();
    const routePath = decodeGooglePolyline(routeData?.encodedPolyline || "");

    if (mapMode === "route" && routePath.length) {
      polylineRef.current = new googleMaps.Polyline({
        path: routePath,
        geodesic: true,
        strokeColor: "#2563eb",
        strokeOpacity: 0.92,
        strokeWeight: 5,
        map,
      });
      routePath.forEach((point) => bounds.extend(point));
    }

    routeStops.forEach((stop, index) => {
      geocoder.geocode({ address: stop.address }, (results, status) => {
        if (status !== "OK" || !results?.[0]) return;

        const position = results[0].geometry.location;
        bounds.extend(position);
        const label = stop.isStart ? "S" : String(mapMode === "route" && activeRouteStartAddress ? index : index + 1);
        const marker =
          googleMaps.marker?.AdvancedMarkerElement && GOOGLE_MAPS_MAP_ID
            ? new googleMaps.marker.AdvancedMarkerElement({
                map,
                position,
                title: stop.customer || stop.address,
                content: Object.assign(document.createElement("div"), {
                  className: "grid h-8 w-8 place-items-center rounded-full bg-blue-600 text-xs font-bold text-white shadow-lg",
                  textContent: label,
                }),
              })
            : new googleMaps.Marker({
                map,
                position,
                label,
                title: stop.customer || stop.address,
              });

        markersRef.current.push(marker);
        map.fitBounds(bounds);
      });
    });

    if (!routeStops.length && routePath.length) {
      map.fitBounds(bounds);
    }
  }, [mapsReady, mapMode, routeStops, routeData, activeRouteStartAddress]);

  return (
    <div className="relative h-full">
      {mapsReady ? (
        <div ref={mapRef} className="h-full w-full" />
      ) : mapEmbedUrl ? (
        <iframe
          title={mapMode === "route" ? "Google map for route starting address" : "Google map for selected dispatch stop"}
          src={mapEmbedUrl}
          className="h-full w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : null}
      {(routeLoading || routeError || mapError || routeData?.distanceMiles) && (
        <div className="absolute left-4 top-4 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 text-sm shadow-xl shadow-slate-900/10 backdrop-blur">
          {routeLoading && <span className="font-semibold text-slate-600">Calculating route...</span>}
          {!routeLoading && routeError && <span className="font-semibold text-amber-700">{routeError}</span>}
          {!routeLoading && !routeError && mapError && <span className="font-semibold text-amber-700">{mapError}</span>}
          {!routeLoading && !routeError && !mapError && routeData?.distanceMiles ? (
            <span className="font-semibold text-slate-700">
              {routeData.distanceMiles} mi
              {routeData.durationText ? ` • ${routeData.durationText}` : ""}
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}


function technicianRouteStartForJob(job, technicians) {
  const technician = technicians.find(
    (item) => normalizeText(item.name) === normalizeText(job?.tech),
  );

  return technician?.routeStartAddress || "";
}


function DispatchView({
  jobs,
  onOpen,
  onRouteOrderChange,
  routeStartAddress = "",
  technicians = [],
  routeOriginMode = "company",
}) {
  const [routeJobIds, setRouteJobIds] = useState([]);
  const orderedJobs = useMemo(
    () => [
      ...routeJobIds
        .map((jobId) => jobs.find((job) => job.id === jobId))
        .filter(Boolean),
      ...jobs.filter((job) => !routeJobIds.includes(job.id)),
    ],
    [jobs, routeJobIds],
  );
  const jobsWithAddresses = useMemo(
    () => orderedJobs.filter((job) => job.address),
    [orderedJobs],
  );
  const [selectedMapJobId, setSelectedMapJobId] = useState(
    jobsWithAddresses[0]?.id || "",
  );
  const [mapMode, setMapMode] = useState("stops");
  const [routeData, setRouteData] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");

  const reorderedRouteIds = (draggedJobId, targetJobId) => {
    if (!draggedJobId || !targetJobId || draggedJobId === targetJobId) return;

    const orderedIds = orderedJobs.map((job) => job.id);
    const draggedIndex = orderedIds.indexOf(draggedJobId);
    const targetIndex = orderedIds.indexOf(targetJobId);

    if (draggedIndex === -1 || targetIndex === -1) return;

    const next = orderedIds.filter((jobId) => jobId !== draggedJobId);
    const nextTargetIndex = next.indexOf(targetJobId);

    if (nextTargetIndex === -1) return;

    next.splice(
      draggedIndex < targetIndex ? nextTargetIndex + 1 : nextTargetIndex,
      0,
      draggedJobId,
    );
    return next;
  };

  const startRouteDrag = (event, jobId) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", jobId);
  };

  const dropRouteJob = (event, targetJobId) => {
    event.preventDefault();
    const draggedJobId = event.dataTransfer.getData("text/plain");
    const nextIds = reorderedRouteIds(draggedJobId, targetJobId);

    if (nextIds) {
      setRouteJobIds(nextIds);
      onRouteOrderChange?.(
        nextIds
          .map((jobId) => orderedJobs.find((job) => job.id === jobId))
          .filter(Boolean),
      );
    }
  };

  const selectedMapJob =
    jobsWithAddresses.find((job) => job.id === selectedMapJobId) ||
    jobsWithAddresses[0];
  const selectedTechnicianStartAddress =
    routeOriginMode === "technician"
      ? technicianRouteStartForJob(selectedMapJob, technicians)
      : "";
  const activeRouteStartAddress =
    selectedTechnicianStartAddress || routeStartAddress;
  const routeUrl = googleMapsRouteUrl(jobsWithAddresses, activeRouteStartAddress);
  const mapAnchorAddress =
    mapMode === "route" && activeRouteStartAddress
      ? activeRouteStartAddress
      : selectedMapJob?.address || jobsWithAddresses[0]?.address || "";
  const mapEmbedUrl = mapAnchorAddress ? googleMapsEmbedUrl(mapAnchorAddress) : "";
  const routeStops = [
    ...(mapMode === "route" && activeRouteStartAddress
      ? [
          {
            id: "route-start",
            customer: "Start",
            address: activeRouteStartAddress,
            window: "Starting address",
            tech: "",
            isStart: true,
          },
        ]
      : []),
    ...jobsWithAddresses,
  ];
  const routeJobStops = useMemo(
    () =>
      jobsWithAddresses.map((job) => ({
        id: job.id,
        customer: job.customer,
        address: job.address,
      })),
    [jobsWithAddresses],
  );

  useEffect(() => {
    if (mapMode !== "route" || routeJobStops.length < 1) return;

    let cancelled = false;
    const frameId = window.requestAnimationFrame(() => {
      setRouteLoading(true);
      setRouteError("");

      computeDispatchRouteApi(
        activeRouteStartAddress,
        routeJobStops,
      )
        .then((data) => {
          if (!cancelled) {
            setRouteData(data);
          }
        })
        .catch((error) => {
          if (!cancelled) {
            setRouteData(null);
            setRouteError(error.message || "Could not calculate route");
          }
        })
        .finally(() => {
          if (!cancelled) {
            setRouteLoading(false);
          }
        });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frameId);
    };
  }, [mapMode, activeRouteStartAddress, routeJobStops]);

  const visibleRouteData = mapMode === "route" && jobsWithAddresses.length ? routeData : null;
  const visibleRouteError = mapMode === "route" && jobsWithAddresses.length ? routeError : "";
  const visibleRouteLoading = mapMode === "route" && jobsWithAddresses.length ? routeLoading : false;

  return (
    <ResizableSplit
      storageKey="dispatch-panel-width"
      defaultLeft={40}
      minLeft={28}
      maxLeft={60}
      className="gap-6"
      left={(
      <ShellCard className="relative flex min-h-[460px] flex-col overflow-hidden p-5 md:min-h-[640px] xl:min-h-[760px] xl:overflow-visible">
        <h2 className="text-lg font-bold text-slate-950">Today’s Route</h2>
        <p className="text-sm text-slate-500">
          Dispatch view for appointments, {industryConfig.technicianLabelPlural.toLowerCase()}, and timing.
        </p>
        <div className="mt-5 min-w-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {orderedJobs.map((job, index) => (
            <div
              key={job.id}
              draggable
              onDragStart={(event) => startRouteDrag(event, job.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => dropRouteJob(event, job.id)}
              className={classNames(
                "flex min-w-0 w-full cursor-grab items-center gap-4 rounded-xl border p-4 text-left active:cursor-grabbing hover:bg-white",
                selectedMapJob?.id === job.id
                  ? "border-blue-200 bg-blue-50"
                  : "border-slate-100 bg-slate-50",
              )}
            >
              <button
                onClick={() => job.address && setSelectedMapJobId(job.id)}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-slate-950 text-sm font-bold text-white"
              >
                {index + 1}
              </button>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-slate-950">
                  {job.customer}
                </div>
                <div className="truncate text-xs text-slate-500">
                  {job.window} • {job.tech}
                </div>
                <div className="mt-1 truncate text-xs text-slate-500">
                  {job.address || "No service address"}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {job.address && (
                  <a
                    href={googleMapsSearchUrl(job.address)}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl border border-blue-100 bg-white p-2 text-blue-600 hover:bg-blue-50"
                    title="Open in Google Maps"
                  >
                    <Icon name="map" size={16} />
                  </a>
                )}
                <button
                  onClick={() => onOpen(job)}
                  className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-50"
                  title="Open job details"
                >
                  <Icon name="chevron" size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
        {routeStops.length > 0 && (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-xl shadow-slate-900/10 backdrop-blur xl:absolute xl:left-5 xl:right-5 xl:top-[calc(100%-13rem)] xl:z-20 xl:mt-0">
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Route order
              </div>
              <Badge tone="slate">{routeStops.length} pins</Badge>
            </div>
            <div className="max-h-[min(58vh,calc(4.5rem*var(--route-stop-count)))] space-y-2 overflow-y-auto pr-1" style={{ "--route-stop-count": routeStops.length }}>
              {routeStops.map((stop, index) => (
                <button
                  key={stop.id || `${stop.address}-${index}`}
                  type="button"
                  draggable={!stop.isStart}
                  onDragStart={(event) => !stop.isStart && startRouteDrag(event, stop.id)}
                  onDragOver={(event) => !stop.isStart && event.preventDefault()}
                  onDrop={(event) => !stop.isStart && dropRouteJob(event, stop.id)}
                  onClick={() => {
                    if (!stop.isStart) {
                      setSelectedMapJobId(stop.id);
                    }
                  }}
                  className={classNames(
                    "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition",
                    selectedMapJob?.id === stop.id
                      ? "border-blue-200 bg-blue-50"
                      : "border-slate-100 bg-slate-50 hover:bg-white",
                  )}
                >
                  <span
                    className={classNames(
                      "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold text-white",
                      stop.isStart ? "bg-emerald-600" : "bg-blue-600",
                    )}
                  >
                    {stop.isStart ? "S" : activeRouteStartAddress ? index : index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-slate-950">
                      {stop.customer}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                      {stop.address}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </ShellCard>
      )}
      right={(
      <ShellCard className="overflow-hidden">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-950">
              Dispatch Map
            </h2>
            <p className="text-sm text-slate-500">
              Show every listed stop, or route from the starting address.
            </p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
            <div className="inline-flex rounded-2xl border border-slate-200 bg-slate-50 p-1">
              {[
                ["stops", "All Stops"],
                ["route", "Route"],
              ].map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setMapMode(mode)}
                  className={classNames(
                    "rounded-xl px-3 py-2 text-xs font-bold transition",
                    mapMode === mode
                      ? "bg-white text-blue-700"
                      : "text-slate-500 hover:text-slate-950",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <a
              href={routeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
            >
              <Icon name="map" size={16} />
              Open Route
            </a>
          </div>
        </div>
        <div className="h-[62vh] min-h-[460px] bg-slate-100 md:h-[70vh] md:min-h-[640px] xl:min-h-[760px]">
          {mapEmbedUrl ? (
            <DispatchMap
              mapMode={mapMode}
              mapEmbedUrl={mapEmbedUrl}
              routeStops={routeStops}
              activeRouteStartAddress={activeRouteStartAddress}
              routeData={visibleRouteData}
              routeLoading={visibleRouteLoading}
              routeError={visibleRouteError}
            />
          ) : (
            <div className="grid h-full place-items-center p-8 text-center text-sm text-slate-500">
              Add a service address to a job to preview it on the dispatch map.
            </div>
            )}
        </div>
      </ShellCard>
      )}
    />
  );
}


export default DispatchView;
