pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()

        buildDiscarder(logRotator(
            numToKeepStr: '20',
            artifactNumToKeepStr: '10'
        ))
    }

    environment {
        SERVER  = "10.249.96.94"
        APP_DIR = "/home/nvsk_node_js_user/RVSK_attendance"
        BRANCH  = "main"
    }

    stages {

        stage('Deploy to Production') {
            steps {
                sshagent(credentials: ['node-server-ssh']) {

                    sh """
ssh -o StrictHostKeyChecking=no nvsk_node_js_user@${SERVER} << 'EOF'

set -e

echo "=================================================="
echo "RVSK Attendance Production Deployment Started"
echo "=================================================="

cd ${APP_DIR}

echo ""
echo "Fetching latest source code..."
git fetch origin

git checkout ${BRANCH}
git reset --hard origin/${BRANCH}

echo ""
echo "Current deployed commit:"
git rev-parse --short HEAD

echo ""
echo "Checking environment file..."

if [ ! -f .env ]; then
    echo "ERROR: .env file not found."
    exit 1
fi

echo ".env file found."

echo ""
echo "Stopping existing deployment..."
docker-compose down || true

echo ""
echo "Building Docker image and starting container..."
docker-compose up -d --build

healthy=0

echo ""
echo "Waiting for application health..."

for i in {1..30}; do

    if curl -fs http://localhost:3003/api/ping >/dev/null; then
        echo "Application is healthy."
        healthy=1
        break
    fi

    echo "Waiting... (\$i/30)"
    sleep 2

done

if [ "\$healthy" -ne 1 ]; then
    echo ""
    echo "Application failed health check."

    echo ""
    echo "Container logs:"
    docker logs rvsk_attendance --tail 100

    exit 1
fi

echo ""
echo "Running container:"
docker ps --filter "name=rvsk_attendance"

echo ""
echo "Cleaning unused Docker images..."
docker image prune -f

echo ""
echo "=================================================="
echo "Production Deployment Completed Successfully"
echo "=================================================="

EOF
"""
                }
            }
        }
    }

    post {

        success {
            echo "✅ Production deployment completed successfully."
        }

        failure {
            echo "❌ Production deployment failed."
        }

        always {
            cleanWs()
        }
    }
}
