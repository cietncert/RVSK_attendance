pipeline {
    agent any

    environment {
        SERVER = "10.249.160.9"
        APP_DIR = "/home/nvsk-dev-user/RVSK_attendance"
        BRANCH = "dev_attendance"
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Deploy') {
            steps {
                sshagent(credentials: ['node-server-ssh-key']) {
                    sh """
                    ssh -o StrictHostKeyChecking=no nvsk-dev-user@${SERVER} << 'EOF'
                    set -e

                    cd ${APP_DIR}

                    git fetch origin
                    git checkout ${BRANCH}
                    git pull origin ${BRANCH}

                    docker compose up -d --build --force-recreate

                    for i in {1..30}; do
                        if curl -fs http://localhost:3003/api/ping >/dev/null; then
                            echo "Application is healthy"
                            break
                        fi
                        echo "Waiting for application..."
                        sleep 2
                    done

                    docker image prune -f

                    EOF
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
