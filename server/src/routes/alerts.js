import { store } from '../db/store.js';

export function listAlerts() {
  const alerts = store.getAlertsDetailed();
  return {
    status: 200,
    data: {
      alerts,
      counts: {
        all: alerts.length,
        triggered: alerts.filter((a) => a.status === 'triggered').length,
        armed: alerts.filter((a) => a.status === 'armed').length,
        paused: alerts.filter((a) => a.status === 'paused').length,
      },
    },
  };
}

export function createAlert(body = {}) {
  try {
    const created = store.createAlert(body || {});
    return { status: 201, data: { ok: true, alert: created } };
  } catch (err) {
    return { status: 400, data: { error: err.message } };
  }
}

export function runNightlyScan() {
  const result = store.simulateNightlyScan();
  return { status: 200, data: { ok: true, ...result } };
}

export function updateAlert(id, body = {}) {
  const updated = store.updateAlert(id, body || {});
  if (!updated) {
    return { status: 404, data: { error: 'Alert not found' } };
  }
  return { status: 200, data: { ok: true, alert: updated } };
}

export function deleteAlert(id) {
  const removed = store.deleteAlert(id);
  if (!removed) {
    return { status: 404, data: { error: 'Alert not found' } };
  }
  return { status: 200, data: { ok: true } };
}
