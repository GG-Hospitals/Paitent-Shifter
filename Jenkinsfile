// Patient Shifter: test -> build image -> push to GHCR -> bump image.tag in the GitOps repo.
// Argo CD sees the GitOps commit and rolls the pod on k3s.
// Jenkins credentials needed:
//   Jenkins     (Username with password: GitHub username + PAT with write:packages) - pushes the image
//   gitops-ssh  (SSH key with write access to ggh-his-gitops)                        - updates image.tag
pipeline {
  agent any

  environment {
    IMAGE           = 'ghcr.io/aadarsh0507/patient-shifter'
    GIT_CRED_ID     = 'Jenkins'
    GITOPS_CRED_ID  = 'gitops-ssh'
    GITOPS_REPO     = 'git@github.com:aadarsh0507/ggh-his-gitops.git'
    GITOPS_BRANCH   = 'main'
    GITOPS_VALUES   = 'helm/patient-shifter/values.yaml'
    DOCKER_BUILDKIT = '1'
  }

  options {
    timestamps()
    timeout(time: 60, unit: 'MINUTES')
    disableConcurrentBuilds()
  }

  triggers { githubPush() }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
        script {
          env.VERSION = "v0.1.${env.BUILD_NUMBER}"
          echo "Building ${env.IMAGE}:${env.VERSION}"
        }
      }
    }

    stage('Backend tests') {
      steps {
        // Runs in a throwaway Node container, so the Jenkins machine needs only Docker.
        sh '''
          docker run --rm -v "$PWD/server":/app -w /app node:22-alpine sh -c "npm ci && npm test"
        '''
      }
    }

    stage('Docker build') {
      steps {
        sh 'docker build -t "${IMAGE}:${VERSION}" -t "${IMAGE}:latest" .'
      }
    }

    stage('Push') {
      steps {
        withCredentials([usernamePassword(credentialsId: env.GIT_CRED_ID, usernameVariable: 'GH_USER', passwordVariable: 'GH_PAT')]) {
          sh '''
            echo "${GH_PAT}" | docker login ghcr.io -u "${GH_USER}" --password-stdin
            docker push "${IMAGE}:${VERSION}"
            docker push "${IMAGE}:latest"
          '''
        }
      }
    }

    stage('Update GitOps') {
      steps {
        dir('gitops-workspace') {
          deleteDir()
          withCredentials([sshUserPrivateKey(credentialsId: env.GITOPS_CRED_ID, keyFileVariable: 'GITOPS_SSH_KEY', usernameVariable: 'GITOPS_SSH_USER')]) {
            sh '''
              set -eu
              export GIT_SSH_COMMAND="ssh -i '${GITOPS_SSH_KEY}' -o IdentitiesOnly=yes -o StrictHostKeyChecking=no"
              git clone --branch "${GITOPS_BRANCH}" "${GITOPS_REPO}" .
              git config user.email "ci@jenkins"
              git config user.name "Jenkins CI"
              test -f "${GITOPS_VALUES}"
              sed -i -E "s/^(  tag: ).*/\\1\\"${VERSION}\\"/" "${GITOPS_VALUES}"
              grep -n -A3 '^image:' "${GITOPS_VALUES}"
              git add "${GITOPS_VALUES}"
              git commit -m "Deploy patient-shifter ${VERSION}"
              git push origin "${GITOPS_BRANCH}"
            '''
          }
        }
      }
    }
  }

  post {
    always { sh 'docker rmi "${IMAGE}:${VERSION}" "${IMAGE}:latest" || true' }
  }
}
