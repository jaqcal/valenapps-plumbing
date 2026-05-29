const express = require('express');
const { z } = require('zod');
const { config } = require('../lib/config');
const { logger } = require('../lib/logger');

const router = express.Router();

const routeStopSchema = z.object({
  id: z.string().optional().default(''),
  customer: z.string().optional().default(''),
  address: z.string().trim().min(1),
});

const computeRouteSchema = z.object({
  origin: z.string().trim().optional().default(''),
  stops: z.array(routeStopSchema).min(1).max(25),
});

function waypointForAddress(address) {
  return { address };
}

function secondsFromGoogleDuration(value) {
  const match = String(value || '').match(/^(\d+)s$/);
  return match ? Number(match[1]) : 0;
}

function formatDuration(seconds) {
  if (!seconds) return '';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (!hours) return `${minutes} min`;
  if (!minutes) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
}

router.post('/route', async (req, res, next) => {
  try {
    const parsed = computeRouteSchema.safeParse(req.body || {});

    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.issues });
    }

    const apiKey = config.GOOGLE_ROUTES_API_KEY || config.GOOGLE_MAPS_API_KEY;

    if (!apiKey) {
      return res.status(503).json({ error: 'Google Routes API key is not configured' });
    }

    const stops = parsed.data.stops.filter((stop) => stop.address);
    const originAddress = parsed.data.origin || stops[0]?.address;
    const routeStops = parsed.data.origin ? stops : stops.slice(1);
    const destinationStop = routeStops[routeStops.length - 1];
    const intermediateStops = routeStops.slice(0, -1);

    if (!originAddress || !destinationStop?.address) {
      return res.json({
        distanceMeters: 0,
        distanceMiles: 0,
        durationSeconds: 0,
        durationText: '',
        encodedPolyline: '',
        stopCount: stops.length,
      });
    }

    const googleResponse = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': [
          'routes.distanceMeters',
          'routes.duration',
          'routes.polyline.encodedPolyline',
          'routes.legs.distanceMeters',
          'routes.legs.duration',
        ].join(','),
      },
      body: JSON.stringify({
        origin: waypointForAddress(originAddress),
        destination: waypointForAddress(destinationStop.address),
        intermediates: intermediateStops.map((stop) => waypointForAddress(stop.address)),
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
        computeAlternativeRoutes: false,
        units: 'IMPERIAL',
      }),
    });

    const data = await googleResponse.json().catch(() => ({}));

    if (!googleResponse.ok) {
      logger.warn({ status: googleResponse.status, data }, 'Google Routes API request failed');
      return res.status(googleResponse.status).json({
        error: data.error?.message || 'Could not compute dispatch route',
      });
    }

    const route = data.routes?.[0] || {};
    const durationSeconds = secondsFromGoogleDuration(route.duration);
    const distanceMeters = Number(route.distanceMeters || 0);

    return res.json({
      distanceMeters,
      distanceMiles: Number((distanceMeters / 1609.344).toFixed(1)),
      durationSeconds,
      durationText: formatDuration(durationSeconds),
      encodedPolyline: route.polyline?.encodedPolyline || '',
      stopCount: stops.length,
      legs: (route.legs || []).map((leg) => ({
        distanceMeters: Number(leg.distanceMeters || 0),
        distanceMiles: Number((Number(leg.distanceMeters || 0) / 1609.344).toFixed(1)),
        durationSeconds: secondsFromGoogleDuration(leg.duration),
        durationText: formatDuration(secondsFromGoogleDuration(leg.duration)),
      })),
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
