pipeline {
    agent any

    environment {
        SERVER = "10.249.160.9"
        APP_DIR = "/home/nvsk-dev-user/RVSK_attendance"
        BRANCH = "dev_attendance"
    }

    stages {

        stage('Deploy') {
            steps {
                sshagent(credentials: ['node-server-ssh']) {
                    sh """
ssh -o StrictHostKeyChecking=no nvsk-dev-user@${SERVER} '
set -e

cd ${APP_DIR}

git fetch origin
git pull origin ${BRANCH}

docker compose up -d --build --force-recreate

healthy=0

for i in {1..30}; do
    if curl -fs http://localhost:3003/api/ping >/dev/null; then
        echo "Application is healthy"
        healthy=1
        break
    fi

    echo "Waiting for application..."
    sleep 2
done

if [ "\$healthy" -ne 1 ]; then
    echo "Health check failed."
    exit 1
fi

docker image prune -f
'
"""
                }
            }
        }
    }

    post {
        success {
            echo 'Deployment completed successfully.'
        }

        failure {
            echo 'Deployment failed.'
        }
    }
}
