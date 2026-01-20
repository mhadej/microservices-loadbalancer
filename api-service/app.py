import os
import time
import random
from datetime import datetime
from flask import Flask, jsonify, request
from flask_cors import CORS
from prometheus_client import Counter, Histogram, Gauge, generate_latest, CollectorRegistry, REGISTRY

app = Flask(__name__)

CORS(app, resources={
    r"/api/*": {
        "origins": "*",
        "methods": ["GET", "POST", "OPTIONS"],
        "allow_headers": ["Content-Type", "Authorization"],
        "supports_credentials": False
    },
    r"/metrics": {
        "origins": "*",
        "methods": ["GET"],
        "allow_headers": ["Content-Type"]
    }
})

SERVICE_NAME = os.getenv('SERVICE_NAME', 'api-unknown')
INSTANCE_ID = os.getenv('INSTANCE_ID', '0')
SERVICE_PORT = int(os.getenv('SERVICE_PORT', 5000))

service_killed = False  
killed_services = []


request_count = Counter(
    'api_requests_total',
    'Total API requests',
    ['service', 'endpoint', 'method', 'status'],
    registry=REGISTRY
)

request_duration = Histogram(
    'api_request_duration_seconds',
    'API request duration',
    ['service', 'endpoint'],
    registry=REGISTRY
)

active_connections = Gauge(
    'api_active_connections',
    'Active connections',
    ['service'],
    registry=REGISTRY
)

service_status = Gauge(
    'api_service_status',
    'Service status (1=healthy, 0=down)',
    ['service', 'instance_id'],
    registry=REGISTRY
)

service_status.labels(service=SERVICE_NAME, instance_id=INSTANCE_ID).set(1)

@app.before_request
def before_request():
    request.start_time = time.time()
    active_connections.labels(service=SERVICE_NAME).inc()

@app.after_request
def after_request(response):
    duration = time.time() - request.start_time
    
    endpoint = request.endpoint or 'unknown'
    request_duration.labels(
        service=SERVICE_NAME,
        endpoint=endpoint
    ).observe(duration)
    
    request_count.labels(
        service=SERVICE_NAME,
        endpoint=endpoint,
        method=request.method,
        status=response.status_code
    ).inc()
    
    active_connections.labels(service=SERVICE_NAME).dec()
    
    response.headers['X-Service-Instance'] = f"{SERVICE_NAME}"
    response.headers['X-Response-Time'] = f"{duration:.3f}s"
    response.headers['Server'] = SERVICE_NAME
    
    return response

@app.route('/api/health', methods=['GET'])
def health():
    """Health check endpoint"""
    if service_killed:
        return jsonify({
            'status': 'unhealthy',
            'service': SERVICE_NAME,
            'instance_id': INSTANCE_ID,
            'timestamp': datetime.now().isoformat()
        }), 503
    
    service_status.labels(service=SERVICE_NAME, instance_id=INSTANCE_ID).set(1)
    
    return jsonify({
        'status': 'healthy',
        'service': SERVICE_NAME,
        'instance_id': INSTANCE_ID,
        'uptime': time.time(),
        'timestamp': datetime.now().isoformat()
    }), 200

@app.route('/health', methods=['GET'])
def health_simple():
    """Simple health check for Docker healthcheck"""
    if service_killed:
        return 'Service Down', 503
    return 'OK', 200

@app.route('/api/data', methods=['GET'])
def get_data():
    """Get sample data with latency simulation"""
    if service_killed:
        return jsonify({'error': 'Service is down'}), 503
    
    latency = random.uniform(0.01, 0.3)
    time.sleep(latency)
    
    return jsonify({
        'service': SERVICE_NAME,
        'instance_id': INSTANCE_ID,
        'data': [
            {'id': 1, 'value': random.randint(100, 999)},
            {'id': 2, 'value': random.randint(100, 999)},
            {'id': 3, 'value': random.randint(100, 999)},
        ],
        'latency': f"{latency:.3f}s",
        'timestamp': datetime.now().isoformat()
    }), 200

@app.route('/api/compute', methods=['POST'])
def compute():
    """Heavy computation endpoint"""
    if service_killed:
        return jsonify({'error': 'Service is down'}), 503
    
    time.sleep(random.uniform(0.5, 2.0))
    
    return jsonify({
        'service': SERVICE_NAME,
        'instance_id': INSTANCE_ID,
        'result': random.randint(1000, 9999),
        'timestamp': datetime.now().isoformat()
    }), 200

@app.route('/api/kill', methods=['POST', 'OPTIONS'])
def kill_service():
    """Kill service (simulates crash for demo)"""
    if request.method == 'OPTIONS':
        return '', 200
    
    global service_killed, killed_services
    
    try:
        data = request.get_json(force=True, silent=True) or {}
        target_instance = data.get('instance_id', INSTANCE_ID)
        
        if str(target_instance) == str(INSTANCE_ID):
            if service_killed:
                return jsonify({
                    'message': f'{SERVICE_NAME} already killed',
                    'instance_id': INSTANCE_ID,
                    'timestamp': datetime.now().isoformat()
                }), 200
            
            service_killed = True
            if INSTANCE_ID not in killed_services:
                killed_services.append(INSTANCE_ID)
            service_status.labels(service=SERVICE_NAME, instance_id=INSTANCE_ID).set(0)
            
            return jsonify({
                'message': f'{SERVICE_NAME} killed',
                'service': SERVICE_NAME,
                'instance_id': INSTANCE_ID,
                'killed_count': len(killed_services),
                'timestamp': datetime.now().isoformat()
            }), 200
        else:
            return jsonify({
                'message': f'Not target instance',
                'target': target_instance,
                'this_instance': INSTANCE_ID
            }), 200
    except Exception as e:
        return jsonify({
            'error': str(e),
            'instance_id': INSTANCE_ID
        }), 200

@app.route('/api/revive', methods=['POST', 'OPTIONS'])
def revive_service():
    """Revive service"""
    if request.method == 'OPTIONS':
        return '', 200
    
    global service_killed, killed_services
    
    try:
        data = request.get_json(force=True, silent=True) or {}
        target_instance = data.get('instance_id', INSTANCE_ID)
        
        if str(target_instance) == str(INSTANCE_ID):
            if not service_killed:
                return jsonify({
                    'message': f'{SERVICE_NAME} already alive',
                    'instance_id': INSTANCE_ID,
                    'timestamp': datetime.now().isoformat()
                }), 200
            
            service_killed = False
            if INSTANCE_ID in killed_services:
                killed_services.remove(INSTANCE_ID)
            service_status.labels(service=SERVICE_NAME, instance_id=INSTANCE_ID).set(1)
            
            return jsonify({
                'message': f'{SERVICE_NAME} revived',
                'service': SERVICE_NAME,
                'instance_id': INSTANCE_ID,
                'killed_count': len(killed_services),
                'timestamp': datetime.now().isoformat()
            }), 200
        else:
            return jsonify({
                'message': f'Not target instance',
                'target': target_instance,
                'this_instance': INSTANCE_ID
            }), 200
    except Exception as e:
        return jsonify({
            'error': str(e),
            'instance_id': INSTANCE_ID
        }), 200

@app.route('/api/reset', methods=['POST'])
def reset_service():
    """Reset service to healthy state"""
    global service_killed, killed_services
    
    service_killed = False
    killed_services = []
    service_status.labels(service=SERVICE_NAME, instance_id=INSTANCE_ID).set(1)
    
    return jsonify({
        'message': f'{SERVICE_NAME} reset to healthy',
        'service': SERVICE_NAME,
        'instance_id': INSTANCE_ID,
        'is_killed': False,
        'timestamp': datetime.now().isoformat()
    }), 200

@app.route('/api/status', methods=['GET'])
def status():
    """Get service status"""
    return jsonify({
        'service': SERVICE_NAME,
        'instance_id': INSTANCE_ID,
        'is_killed': service_killed,
        'timestamp': datetime.now().isoformat()
    }), 200

@app.route('/api/services/all', methods=['GET'])
def all_services_status():
    """Get status of all services - returns instance info"""
    return jsonify({
        'service': SERVICE_NAME,
        'instance_id': INSTANCE_ID,
        'is_killed': service_killed,
        'timestamp': datetime.now().isoformat()
    }), 200

@app.route('/metrics', methods=['GET'])
def metrics():
    """Prometheus metrics endpoint"""
    return generate_latest(REGISTRY), 200, {'Content-Type': 'text/plain; charset=utf-8'}

@app.route('/error', methods=['GET'])
def error_handler():
    """Error page for Traefik"""
    return jsonify({
        'error': 'Service unavailable',
        'service': SERVICE_NAME,
        'timestamp': datetime.now().isoformat()
    }), 503

if __name__ == '__main__':
    print(f"🚀 Starting {SERVICE_NAME} (Instance {INSTANCE_ID}) on port {SERVICE_PORT}")
    print(f"🟢 Status: HEALTHY (service_killed={service_killed})")
    app.run(host='0.0.0.0', port=SERVICE_PORT, debug=False, threaded=True)