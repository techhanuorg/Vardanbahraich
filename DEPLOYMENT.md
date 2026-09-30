# PRODUCTION DEPLOYMENT GUIDE

## Containerized Deployment with Docker Compose

1. **Clone & Configure Environment**:
```bash
cp backend/.env.example backend/.env
# Edit production secrets in backend/.env
```

2. **Build and Launch Containers**:
```bash
docker-compose up -d --build
```

3. **Verify Container Health**:
```bash
docker-compose ps
docker-compose logs -f backend
```

4. **Production Ports**:
- Dashboard UI: `http://<SERVER_IP>:3000`
- REST API: `http://<SERVER_IP>:5000/api`
- PostgreSQL: `5432`
