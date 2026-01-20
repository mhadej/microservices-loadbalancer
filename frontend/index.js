const API_BASE = '';
const POLL_INTERVAL = 600;

let pollInterval = null;

let serviceCards = new Map();

document.addEventListener('DOMContentLoaded', () => {
    console.log('Frontend initialized');
    updateServiceStatus();
    pollInterval = setInterval(updateServiceStatus, POLL_INTERVAL);
});

async function updateServiceStatus() {
    try {
        const grid = document.getElementById('servicesGrid');

        const requests = [];
        for (let i = 0; i < 3; i++) {
            requests.push(
                fetch(`/api/services/all`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json' },
                })
                    .then((res) => (res.ok ? res.json() : null))
                    .catch(() => null),
            );
        }

        const results = await Promise.all(requests);

        const uniqueServices = new Map();
        results.forEach((data) => {
            if (data && data.instance_id) {
                uniqueServices.set(data.instance_id, data);
            }
        });

        if (uniqueServices.size === 0) {
            for (let i = 1; i <= 3; i++) {
                uniqueServices.set(i.toString(), {
                    service: `api-${i}`,
                    instance_id: i.toString(),
                    is_killed: true,
                    timestamp: new Date().toISOString(),
                });
            }
        }

        if (serviceCards.size === 0) {
            for (let i = 1; i <= 3; i++) {
                const data = uniqueServices.get(i.toString());
                const status =
                    data && !data.is_killed ? 'healthy' : 'unhealthy';
                const card = createServiceCard(data, status);
                card.id = `service-card-${i}`;
                grid.appendChild(card);
                serviceCards.set(i.toString(), card);
            }
        } else {
            for (let i = 1; i <= 3; i++) {
                const data = uniqueServices.get(i.toString());
                const status =
                    data && !data.is_killed ? 'healthy' : 'unhealthy';
                const card = serviceCards.get(i.toString());
                if (card) {
                    updateServiceCard(card, data, status);
                }
            }
        }
    } catch (error) {
        console.error('Error updating service status:', error);
        log('Error updating service status', 'error');
    }
}

function updateServiceCard(card, data, status) {
    if (!data) return;

    card.className = `service-card ${status}`;

    const isHealthy = !data.is_killed && status === 'healthy';
    const statusText = isHealthy ? '✅ Healthy' : '❌ Unhealthy';
    const instanceId = data.instance_id;

    const allCards = document.querySelectorAll('.service-card');
    const killedCards = document.querySelectorAll('.service-card.unhealthy');
    const canKillMore = killedCards.length < 2;

    card.innerHTML = `
        <div class="service-header">
            <div>
                <div class="service-name">${data.service || 'Unknown Service'}</div>
                <div class="service-status ${status}">${statusText}</div>
            </div>
        </div>
        <div class="service-details">
            <div><span class="detail-label">Instance ID:</span> ${instanceId}</div>
            <div><span class="detail-label">Status:</span> ${isHealthy ? 'Running' : 'Down'}</div>
            <div><span class="detail-label">Uptime:</span> ${new Date(data.timestamp).toLocaleTimeString()}</div>
        </div>
        <div class="service-actions">
            ${
                isHealthy
                    ? `<button class="btn btn-small btn-danger" onclick="killServiceById('${instanceId}')" ${!canKillMore ? 'disabled' : ''} title="${!canKillMore ? 'At least 1 service must stay healthy' : ''}">⚡ Kill</button>`
                    : `<button class="btn btn-small btn-success" onclick="reviveServiceById('${instanceId}')">✨ Revive</button>`
            }
        </div>
    `;
}

function createServiceCard(data, status) {
    const card = document.createElement('div');
    card.className = `service-card ${status}`;

    const isHealthy = !data.is_killed && status === 'healthy';
    const statusText = isHealthy ? '✅ Healthy' : '❌ Unhealthy';
    const instanceId = data.instance_id;

    card.innerHTML = `
        <div class="service-header">
            <div>
                <div class="service-name">${data.service || 'Unknown Service'}</div>
                <div class="service-status ${status}">${statusText}</div>
            </div>
        </div>
        <div class="service-details">
            <div><span class="detail-label">Instance ID:</span> ${instanceId}</div>
            <div><span class="detail-label">Status:</span> ${isHealthy ? 'Running' : 'Down'}</div>
            <div><span class="detail-label">Uptime:</span> ${new Date(data.timestamp).toLocaleTimeString()}</div>
        </div>
        <div class="service-actions">
            ${
                isHealthy
                    ? `<button class="btn btn-small btn-danger" onclick="killServiceById('${instanceId}')">⚡ Kill</button>`
                    : `<button class="btn btn-small btn-success" onclick="reviveServiceById('${instanceId}')">✨ Revive</button>`
            }
        </div>
    `;

    return card;
}

async function killServiceById(instanceId) {
    try {
        const cards = document.querySelectorAll('.service-card.unhealthy');
        const killedCount = cards.length;

        if (killedCount >= 2) {
            log(
                `❌ Cannot kill more services! At least 1 must stay healthy.`,
                'error',
            );
            return;
        }

        log(`⚡ Killing service instance ${instanceId}...`, 'warning');

        const portMap = {
            1: 5001,
            2: 5002,
            3: 5003,
        };

        const port = portMap[instanceId];
        if (!port) {
            log(`❌ Unknown instance ID: ${instanceId}`, 'error');
            return;
        }

        const response = await fetch(`http://localhost:${port}/api/kill`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ instance_id: instanceId }),
        });

        if (response.ok) {
            const data = await response.json();
            log(
                `⚡ Killed: ${data.service} (Instance ${data.instance_id})`,
                'warning',
            );
        } else {
            log(`❌ Kill failed: ${response.status}`, 'error');
        }

        setTimeout(() => {
            updateServiceStatus();
        }, 300);
    } catch (error) {
        log(`Error killing service: ${error.message}`, 'error');
    }
}

async function reviveServiceById(instanceId) {
    try {
        log(`✨ Reviving service instance ${instanceId}...`, 'info');

        const portMap = {
            1: 5001,
            2: 5002,
            3: 5003,
        };

        const port = portMap[instanceId];
        if (!port) {
            log(`❌ Unknown instance ID: ${instanceId}`, 'error');
            return;
        }

        const response = await fetch(`http://localhost:${port}/api/revive`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ instance_id: instanceId }),
        });

        if (response.ok) {
            const data = await response.json();
            log(
                `✨ Revived: ${data.service} (Instance ${data.instance_id})`,
                'success',
            );
        } else {
            log(`❌ Revive failed: ${response.status}`, 'error');
        }

        setTimeout(() => {
            updateServiceStatus();
        }, 500);
    } catch (error) {
        log(`Error reviving service: ${error.message}`, 'error');
    }
}

async function testApi() {
    try {
        log('Testing API...', 'info');
        const response = await fetch(`/api/data`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
        });

        if (response.ok) {
            const data = await response.json();
            log(
                `✅ API Response from ${data.service} (Instance ${data.instance_id}): ${data.latency}`,
                'success',
            );
        } else {
            log(`❌ API Error: ${response.status}`, 'error');
        }
    } catch (error) {
        log(`❌ Request failed: ${error.message}`, 'error');
    }
}

async function stressTest() {
    try {
        log('Starting stress test (10 requests)...', 'info');
        const requests = [];

        for (let i = 0; i < 10; i++) {
            requests.push(
                fetch(`/api/data`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json' },
                })
                    .then((res) => {
                        if (res.ok) {
                            return res.json().then((data) => ({
                                success: true,
                                service: data.service,
                                instance_id: data.instance_id,
                                latency: data.latency,
                            }));
                        } else {
                            return { success: false, status: res.status };
                        }
                    })
                    .catch((err) => ({ success: false, error: err.message })),
            );
        }

        const results = await Promise.all(requests);
        const successful = results.filter((r) => r.success).length;
        const failed = results.filter((r) => !r.success).length;

        log(
            `✅ Stress test completed: ${successful} successful, ${failed} failed`,
            'success',
        );

        results.forEach((result, index) => {
            if (result.success) {
                log(
                    `  [${index + 1}] ${result.service} (Instance ${result.instance_id}): ${result.latency}`,
                    'success',
                );
            } else {
                log(
                    `  [${index + 1}] Failed: ${result.error || result.status}`,
                    'error',
                );
            }
        });
    } catch (error) {
        log(`Stress test error: ${error.message}`, 'error');
    }
}

async function heavyCompute() {
    try {
        log('Starting heavy computation...', 'info');
        const response = await fetch(`/api/compute`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
        });

        if (response.ok) {
            const data = await response.json();
            log(
                `✅ Compute result from ${data.service}: ${data.result}`,
                'success',
            );
        } else {
            log(`❌ Compute failed: ${response.status}`, 'error');
        }
    } catch (error) {
        log(`❌ Compute error: ${error.message}`, 'error');
    }
}

function clearLog() {
    document.getElementById('logContent').innerHTML = '';
    log('Log cleared', 'info');
}

function log(message, type = 'info') {
    const logContent = document.getElementById('logContent');
    const entry = document.createElement('div');

    const timestamp = new Date().toLocaleTimeString();
    entry.className = `log-entry ${type}`;
    entry.innerHTML = `<span class="timestamp">[${timestamp}]</span>${message}`;

    logContent.appendChild(entry);
    logContent.scrollTop = logContent.scrollHeight;

    while (logContent.children.length > 100) {
        logContent.removeChild(logContent.firstChild);
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    console.log('Frontend initialized');

    console.log('Resetting all services to healthy...');
    try {
        const resetPromises = [];
        for (let i = 0; i < 3; i++) {
            resetPromises.push(
                fetch(`/api/reset`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                }).catch(() => null),
            );
        }
        await Promise.all(resetPromises);
        console.log('All services reset');
    } catch (e) {
        console.error('Reset error:', e);
    }

    updateServiceStatus();
    pollInterval = setInterval(updateServiceStatus, POLL_INTERVAL);
});
