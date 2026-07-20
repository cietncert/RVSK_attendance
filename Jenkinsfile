pipeline {
    agent any

    options {
        // Show timestamps in Jenkins console output
        timestamps()

        // Prevent multiple deployments from running simultaneously
        disableConcurrentBuilds()

        // Keep only the latest 20 builds and 10 sets of artifacts
        buildDiscarder(logRotator(
            numToKeepStr: '20',
            artifactNumToKeepStr: '10'
        ))
    }

    environment {
        SERVER  = "10.249.160.9"
        APP_DIR = "/home/nvsk-dev-user/RVSK_attendance"
        BRANCH  = "dev_attendance"
    }

    stages {

        stage('Deploy') {
            steps {
                sshagent(credentials: ['node-server-ssh']) {
                    sh """
ssh -o StrictHostKeyChecking=no nvsk-dev-user@${SERVER} '
set -e

echo "=========================================="
echo "RVSK Attendance Deployment Started"
echo "=========================================="

cd ${APP_DIR}

echo ""
echo "Fetching latest code..."
git fetch origin
git pull origin ${BRANCH}

echo ""
echo "Currently deployed commit:"
git rev-parse --short HEAD

echo ""
echo "Building and starting Docker container..."
docker compose up -d --build --force-recreate

healthy=0

echo ""
echo "Performing health check..."

for i in {1..30}; do
    if curl -fs http://localhost:3003/api/ping >/dev/null; then
        echo "Application is healthy."
        healthy=1
        break
    fi

    echo "Waiting for application... (\$i/30)"
    sleep 2
done

if [ "\$healthy" -ne 1 ]; then
    echo "Health check failed."
    exit 1
fi

echo ""
echo "Running container:"
docker ps --filter "name=rvsk_attendance"

echo ""
echo "Cleaning unused Docker images..."
docker image prune -f

echo ""
echo "=========================================="
echo "Deployment completed successfully."
echo "=========================================="
'
"""
                }
            }
        }
    }

    post {
        success {
            echo "✅ Deployment completed successfully."
        }

        failure {
            echo "❌ Deployment failed."

            script {
                currentBuild.result = 'FAILURE'
            }
        }

        always {
            cleanWs()
        }
    }
}
