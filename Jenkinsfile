// Patient Shifter — CI/CD
//
//   checkout → tests → Sonar → Trivy (source) → build ONE image → Trivy (image) → push to GHCR
//            → update image tag in the GitOps repo → Argo CD syncs helm/patient-shifter to k3s
//
// One image / one GHCR package (built from the repo root Dockerfile):
//   ghcr.io/aadarsh0507/patient-shifter = the React build + the Node API in a single container (port 5000)
//
// Only 'main' builds and deploys.
// The mobile APK is NOT built here (needs the Android SDK) — see mobile/README.md.
// NEVER set TEST_DB_NAME on Jenkins: the database tests wipe the database they run against, so they stay skipped here.

def deployBranches() { return ['main'] }

// trivy from the agent if installed, otherwise the official container (workspace mounted, cwd = workspace)
def trivyCmd() {
  def local = sh(returnStatus: true, script: 'command -v trivy >/dev/null 2>&1') == 0
  return local
    ? 'trivy'
    : "docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v \"${env.WORKSPACE}\":/workspace -w /workspace aquasec/trivy:latest"
}

pipeline {
  agent any

  environment {
    REGISTRY_URL    = 'https://ghcr.io'
    GH_NAMESPACE    = 'aadarsh0507'   // lowercase
    GH_OWNER        = 'aadarsh0507'   // GitHub username (must match the owner of the image package)
    DOCKER_BUILDKIT = '1'
    // Jenkins → Credentials: kind "Username with password". ID must match this value (GitHub username + PAT).
    // Used for: docker login ghcr.io, image push, git release tag push (the PAT needs repo + write:packages).
    GIT_CRED_ID     = 'Jenkins'

    // Jenkins → GitOps repository SSH credential ("SSH Username with private key"), ID: gitops-ssh
    GITOPS_CRED_ID  = 'gitops-ssh'
    GITOPS_REPO     = 'git@github.com:aadarsh0507/ggh-his-gitops.git'
    GITOPS_BRANCH   = 'main'
    // Path of the chart values INSIDE the GitOps repo. The pipeline rewrites `repository:` and `tag:` under image:
    GITOPS_VALUES   = 'helm/patient-shifter/values.yaml'

    // The package name is fixed (the repo itself is spelled "Paitent-Shifter"), so the chart and the image always agree.
    IMAGE_APP       = 'ghcr.io/aadarsh0507/patient-shifter'

    // Only used in the final log line
    K3S_NODE_IP     = '172.16.5.247'

    SONAR_TOKEN_ID  = 'sonar-token'

    // Trivy policy: only CRITICAL fails the build (HIGH is reported). Add exceptions to .trivyignore.
    TRIVY_SEV_MAIN  = 'CRITICAL'
    TRIVY_SEV_DEV   = 'CRITICAL'
  }

  options {
    timestamps()
    timeout(time: 60, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '20'))
    disableConcurrentBuilds()
  }

  // Build immediately on a GitHub push webhook (job config: "GitHub hook trigger for GITScm polling",
  // webhook payload URL <jenkins-url>/github-webhook/, application/json, "Just the push event").
  // pollSCM is only a fallback in case the webhook does not fire.
  triggers {
    githubPush()
    pollSCM('H/5 * * * *')
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
        script {
          // Prefer Jenkins-provided GIT_BRANCH, fall back to git
          def rawBranch = env.GIT_BRANCH ?: sh(returnStdout: true, script: 'git rev-parse --abbrev-ref HEAD').trim()
          // 'origin/main' or 'origin1/main' → 'main'
          env.BRANCH_NAME = rawBranch.replaceFirst(/^origin1?\//, '')
          echo "Active git branch: ${env.BRANCH_NAME} (raw: ${rawBranch})"
        }
      }
    }

    /* ---------- 1) Unit tests + client build (inside throw-away node containers) ---------- */
    stage('Tests') {
      parallel {
        stage('Server') {
          steps {
            // No database needed: the database tests are skipped unless TEST_DB_NAME is set.
            sh '''
              set -eu
              docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -e npm_config_cache=/tmp/.npm \
                -v "$WORKSPACE/server":/app -w /app node:22-alpine \
                sh -c "npm ci --no-audit --no-fund && npm test"
            '''
          }
        }
        stage('Client build') {
          steps {
            sh '''
              set -eu
              docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -e npm_config_cache=/tmp/.npm \
                -v "$WORKSPACE/client":/app -w /app node:22-alpine \
                sh -c "npm ci --no-audit --no-fund && npm run build"
            '''
          }
        }
      }
    }

    /* ---------- 2) SonarQube code scan ---------- */
    stage('Sonar Scan') {
      when { expression { return deployBranches().contains(env.BRANCH_NAME) } }
      steps {
        script {
          def scannerHome = tool name: 'sonar-scanner',
                                 type: 'hudson.plugins.sonar.SonarRunnerInstallation'

          def rawRepo = sh(returnStdout: true,
                           script: "basename -s .git \$(git config --get remote.origin.url)").trim()
          def sqKey   = rawRepo.replaceAll('[^A-Za-z0-9:_\\-\\.]', '-')

          // Token comes only from SonarQube server config (Manage Jenkins > Configure System > sonar)
          withSonarQubeEnv('sonar') {
            if (fileExists('sonar-project.properties')) {
              sh """
                ${scannerHome}/bin/sonar-scanner \
                  -Dproject.settings=sonar-project.properties \
                  -Dsonar.scm.provider=git \
                  -Dsonar.scm.forceReloadAll=true
              """
            } else {
              sh """
                ${scannerHome}/bin/sonar-scanner \
                  -Dsonar.projectKey=${sqKey} \
                  -Dsonar.projectName=${rawRepo} \
                  -Dsonar.sources=server/src,client/src \
                  -Dsonar.tests=server/tests \
                  -Dsonar.exclusions=**/node_modules/**,**/dist/**,**/build/**,mobile/**,**/*.min.js,**/*.map,**/.env,**/*.env,**/public/** \
                  -Dsonar.sourceEncoding=UTF-8 \
                  -Dsonar.scm.provider=git \
                  -Dsonar.scm.forceReloadAll=true
              """
            }
          }
        }
      }
    }

    /* ---------- 3) Sonar Quality Gate ---------- */
    stage('Quality Gate') {
      when { expression { return deployBranches().contains(env.BRANCH_NAME) } }
      steps {
        timeout(time: 10, unit: 'MINUTES') {
          waitForQualityGate abortPipeline: true
        }
      }
    }

    /* ---------- 4) Trivy source scan (dependency vulnerabilities in the lock files) ---------- */
    stage('Trivy Code Scan') {
      steps {
        script {
          sh 'mkdir -p reports'
          def sev = (env.BRANCH_NAME == 'main') ? env.TRIVY_SEV_MAIN : env.TRIVY_SEV_DEV
          echo "Trivy filesystem scan: failing on ${sev}"
          def ignore = fileExists('.trivyignore') ? '--ignorefile .trivyignore' : ''
          def trivy  = trivyCmd()
          int rc = sh(returnStatus: true, script: """
            ${trivy} fs --no-progress --skip-version-check \
              --severity ${sev} --exit-code 1 \
              --format json -o reports/trivy-fs.json \
              --skip-dirs .git --skip-dirs node_modules --skip-dirs dist --skip-dirs build \
              --skip-dirs reports --skip-dirs mobile --skip-dirs .playwright-mcp \
              --scanners vuln \
              ${ignore} \
              . \
              > reports/trivy-fs-console.txt 2>&1
          """)
          archiveArtifacts artifacts: 'reports/trivy-fs*', allowEmptyArchive: true
          if (rc != 0) {
            error "Trivy found ${sev} vulnerabilities in the source tree. Check reports/trivy-fs.json"
          }
        }
      }
    }

    /* ---------- 5) Docker build ---------- */
    stage('Docker Build') {
      when { expression { return deployBranches().contains(env.BRANCH_NAME) } }
      steps {
        script {
          env.RAW_REPO = sh(returnStdout: true,
                            script: "basename -s .git \$(git config --get remote.origin.url)").trim()

          def shortSha = env.GIT_COMMIT.take(7)
          def buildNo  = env.BUILD_NUMBER

          // Provisional version for the LOCAL build/tag only — sequential, based on the latest git tag
          // (bump MAJOR/MINOR manually by pushing e.g. v2.0.0). The Push stage confirms the REAL version
          // right before pushing, retrying with the next number if a concurrent build claimed it first.
          def latestTag = sh(returnStdout: true,
                             script: "git describe --tags --abbrev=0 2>/dev/null || echo v0.0.0").trim()
          def parts = latestTag.replace('v', '').tokenize('.')
          def MAJOR = (parts.size() > 0 ? parts[0].replaceAll('[^0-9].*', '') : '0') as int
          def MINOR = (parts.size() > 1 ? parts[1].replaceAll('[^0-9].*', '') : '0') as int
          def PATCH = (parts.size() > 2 ? parts[2].replaceAll('[^0-9].*', '') : '0') as int

          env.NEXT_VERSION = "v${MAJOR}.${MINOR}.${PATCH + 1}"
          env.RC_VERSION   = "${env.NEXT_VERSION}-rc.${buildNo}"

          def isMain = (env.BRANCH_NAME == 'main')
          env.TAGS = isMain
            ? "prod,latest,${env.NEXT_VERSION},${shortSha}"
            : "dev,${env.RC_VERSION},${shortSha}"
          env.PRIMARY_TAG = env.TAGS.split(',')[0]
          def versionLabel = isMain ? env.NEXT_VERSION : env.RC_VERSION

          echo "Building ${env.IMAGE_APP}:${env.PRIMARY_TAG} (branch: ${env.BRANCH_NAME})"

          // Pre-flight: Dockerfile + docker daemon (GHCR login happens in Push only).
          sh '''
            set -eu
            echo "=== Docker pre-flight ==="
            echo "Workspace: $(pwd)"
            test -f Dockerfile || { echo "ERROR: ./Dockerfile not found in workspace root."; exit 1; }
            command -v docker >/dev/null 2>&1 || { echo "ERROR: docker CLI not installed on this Jenkins agent."; exit 1; }
            docker info >/dev/null 2>&1 || {
              echo "ERROR: cannot reach Docker daemon (permission denied?). Add jenkins user to docker group."
              exit 1
            }
            echo "Docker daemon OK."
          '''

          def labels = """ \
            --label org.opencontainers.image.source=https://github.com/GG-Hospitals/${env.RAW_REPO} \
            --label ci.branch=${env.BRANCH_NAME} \
            --label ci.sha=${env.GIT_COMMIT} \
            --label ci.build=${buildNo} \
            --label ci.repo=${env.RAW_REPO} \
            --label ci.version=${versionLabel}"""

          sh "docker build -f Dockerfile -t ${env.IMAGE_APP}:${env.PRIMARY_TAG} ${labels} ."

          for (t in env.TAGS.split(',')) {
            def tag = t.trim()
            if (tag && tag != env.PRIMARY_TAG) {
              sh "docker tag ${env.IMAGE_APP}:${env.PRIMARY_TAG} ${env.IMAGE_APP}:${tag}"
            }
          }
        }
      }
    }

    /* ---------- 6) Trivy image scan (reports archived even on FAIL) ---------- */
    stage('Trivy Scan') {
      when { expression { return deployBranches().contains(env.BRANCH_NAME) } }
      steps {
        script {
          sh 'mkdir -p reports'
          def trivy  = trivyCmd()
          def ignore = fileExists('.trivyignore') ? '--ignorefile .trivyignore' : ''
          def totalCritical = 0

          [[name: 'app', image: env.IMAGE_APP]].each { img ->
            def ref = "${img.image}:${env.PRIMARY_TAG}"
            if (sh(returnStatus: true, script: "docker image inspect ${ref} >/dev/null 2>&1") != 0) {
              error "Image ${ref} not found. Cannot scan."
            }
            // Report HIGH + CRITICAL for visibility (never fails)…
            sh """
              ${trivy} image --no-progress --skip-version-check \
                --severity CRITICAL,HIGH --exit-code 0 --format table ${ignore} ${ref} \
                > reports/trivy-${img.name}-summary.txt 2>&1 || true
            """
            // …and a CRITICAL-only JSON used for the pass/fail decision.
            sh """
              ${trivy} image --no-progress --skip-version-check \
                --severity CRITICAL --exit-code 0 --format json -o reports/trivy-${img.name}.json ${ignore} ${ref} \
                > reports/trivy-${img.name}-console.txt 2>&1 || true
            """
            def n = 0
            if (fileExists("reports/trivy-${img.name}.json")) {
              def s = sh(returnStdout: true,
                         script: "grep -o '\"Severity\":\"CRITICAL\"' reports/trivy-${img.name}.json 2>/dev/null | wc -l || echo 0").trim()
              n = s.isInteger() ? s.toInteger() : 0
            }
            echo "${img.name}: ${n} CRITICAL vulnerabilities"
            totalCritical += n
          }

          archiveArtifacts artifacts: 'reports/*', allowEmptyArchive: true
          if (totalCritical > 0) {
            error "Trivy found ${totalCritical} CRITICAL vulnerabilities in the image. Check reports/trivy-*.json"
          }
          echo 'Trivy Scan Passed: no CRITICAL vulnerabilities (HIGH ones are listed in reports/trivy-*-summary.txt)'
        }
      }
    }

    /* ---------- 7) Push to GHCR (only if everything above passed) ---------- */
    stage('Push') {
      when { expression { return deployBranches().contains(env.BRANCH_NAME) } }
      steps {
        script {
          [env.IMAGE_APP].each { image ->
            if (sh(returnStatus: true, script: "docker image inspect ${image}:${env.PRIMARY_TAG} >/dev/null 2>&1") != 0) {
              error "Image ${image}:${env.PRIMARY_TAG} not found. Cannot push to registry."
            }
          }

          // Confirm release version — 'main' only. Claim the real git tag BEFORE pushing any image tag so the
          // pushed version is unique across builds. env.NEXT_VERSION from Docker Build is provisional; if
          // another build wins the tag push, retry with the next number and re-tag before pushing.
          if (env.BRANCH_NAME == 'main') {
            withCredentials([usernamePassword(credentialsId: env.GIT_CRED_ID,
                                              usernameVariable: 'GH_USER',
                                              passwordVariable: 'GH_PAT')]) {
              sh 'mkdir -p reports; git config user.email "ci@jenkins"; git config user.name "Jenkins CI"'

              // Left as literal ${GH_USER}/${GH_PAT} — expanded by the SHELL, never printed by Groovy.
              // owner/repo come from the URL Jenkins actually cloned (https or ssh form), not from guessed settings.
              def ghPath = sh(returnStdout: true,
                              script: "git config --get remote.origin.url | sed -E 's#^.*github[.]com[:/]##; s#[.]git/?\$##'").trim()
              if (!ghPath.contains('/')) { error "Cannot derive owner/repo from the checkout URL (got '${ghPath}'). Only github.com remotes are supported." }
              echo "Release tags will be pushed to github.com/${ghPath}"
              def remote = 'https://${GH_USER}:${GH_PAT}@github.com/' + ghPath + '.git'
              def confirmedVersion = null
              def maxAttempts = 10

              // Fail fast (with git's real message) if the credential cannot reach the repository at all.
              def lsRc = sh(returnStatus: true, script: "git ls-remote --tags ${remote} > reports/remote-tags.txt 2> reports/remote-tags.err")
              if (lsRc != 0) {
                sh 'cat reports/remote-tags.err || true'
                error "Cannot read tags from github.com/${ghPath}. 'Repository not found' on GitHub also means the token cannot see the repo: for a private repo the PAT in credential '${env.GIT_CRED_ID}' needs the repo scope (or fine-grained Contents: Read and write on this repository), and it must belong to a user with access (see error above)."
              }

              for (int attempt = 0; attempt < maxAttempts && confirmedVersion == null; attempt++) {
                def latestTag = sh(returnStdout: true,
                                   script: "git ls-remote --tags ${remote} 2>/dev/null | sed -E 's#.*refs/tags/##' | grep -E '^v[0-9]+\\.[0-9]+\\.[0-9]+\$' | sort -t. -k1,1V -k2,2V -k3,3V | tail -1 || true").trim()
                if (!latestTag) latestTag = 'v0.0.0'

                def parts = latestTag.replace('v', '').tokenize('.')
                def MAJOR = (parts.size() > 0 ? parts[0] as int : 0)
                def MINOR = (parts.size() > 1 ? parts[1] as int : 0)
                def PATCH = (parts.size() > 2 ? parts[2] as int : 0)
                def candidate = "v${MAJOR}.${MINOR}.${PATCH + 1}"

                sh "git tag -d ${candidate} >/dev/null 2>&1 || true"
                def pushRc = sh(returnStatus: true,
                                script: "git tag -a ${candidate} -m 'Release ${candidate} from Jenkins' && git push ${remote} refs/tags/${candidate} > reports/tag-push.log 2>&1")
                if (pushRc == 0) {
                  confirmedVersion = candidate
                  echo "Claimed release version ${confirmedVersion} (attempt ${attempt + 1})"
                } else {
                  def pushOut = sh(returnStdout: true, script: 'cat reports/tag-push.log 2>/dev/null || true').trim()
                  sh "git tag -d ${candidate} >/dev/null 2>&1 || true"
                  // Only a genuine race (tag already exists remotely) is retried; anything else is a real failure.
                  if (pushOut.contains('already exists') || pushOut.contains('rejected') || pushOut.contains('fetch first')) {
                    echo "Version ${candidate} was claimed by another build — retrying (attempt ${attempt + 1})"
                  } else {
                    error "Pushing tag ${candidate} failed (not a version clash):\n${pushOut}\nCheck that the PAT in credential '${env.GIT_CRED_ID}' has write access (repo / contents:write) to ${ghPath}."
                  }
                }
              }
              if (!confirmedVersion) {
                error "Could not claim a unique release tag after ${maxAttempts} attempts — too much concurrent build traffic on main."
              }

              if (confirmedVersion != env.NEXT_VERSION) {
                [env.IMAGE_APP].each { image ->
                  sh "docker tag ${image}:${env.NEXT_VERSION} ${image}:${confirmedVersion}"
                }
                env.TAGS = env.TAGS.replace(env.NEXT_VERSION, confirmedVersion)
              }
              env.NEXT_VERSION = confirmedVersion
            }
          }

          withCredentials([usernamePassword(credentialsId: env.GIT_CRED_ID,
                                            usernameVariable: 'GH_USER',
                                            passwordVariable: 'GH_PAT')]) {
            sh '''
              echo "Logging into GitHub Container Registry..."
              echo "${GH_PAT}" | docker login ghcr.io -u "${GH_USER}" --password-stdin
            '''

            sh 'mkdir -p reports'
            def failed = []
            [env.IMAGE_APP].each { image ->
              env.TAGS.split(',').each { t ->
                def tag = t.trim()
                if (!tag) return
                def ref = "${image}:${tag}"
                if (sh(returnStatus: true, script: "docker image inspect ${ref} >/dev/null 2>&1") != 0) {
                  failed.add("${ref} (not found)")
                  return
                }
                def logName = "${image.tokenize('/').last()}-${tag}".replaceAll('[^A-Za-z0-9._-]', '_')
                // The first push of an image uploads every layer; GHCR occasionally rejects or drops the final
                // manifest step. Layers are cached after the first try, so retrying is cheap.
                int rc = 1
                for (int attempt = 1; attempt <= 3 && rc != 0; attempt++) {
                  rc = sh(returnStatus: true, script: "docker push ${ref} > reports/push-${logName}.log 2>&1; r=\$?; tail -n 15 reports/push-${logName}.log; exit \$r")
                  if (rc != 0 && attempt < 3) {
                    echo "Push of ${ref} failed (attempt ${attempt}/3) — retrying in ${attempt * 10}s"
                    sleep(time: attempt * 10, unit: 'SECONDS')
                  }
                }
                if (rc == 0) {
                  echo "SUCCESS: pushed ${ref}"
                } else {
                  sh "echo '--- last lines of push log for ${ref} ---'; tail -n 25 reports/push-${logName}.log || true"
                  failed.add("${ref} (push failed after 3 attempts — see reports/push-${logName}.log)")
                }
              }
            }
            if (failed) {
              error "Failed to push: ${failed.join(', ')}"
            }
            echo 'SUCCESS: all image tags pushed'
          }
        }
      }
    }

    /* ---------- 8) Update GitOps repository (Argo CD deploys to k3s) ---------- */
    stage('Update GitOps') {
      // Only main changes the cluster.
      when { expression { return env.BRANCH_NAME == 'main' } }
      steps {
        script {
          // Deploy the immutable release version (e.g. v0.0.2) — never "latest".
          env.GITOPS_IMAGE_TAG = env.NEXT_VERSION

          echo "=== Updating GitOps repository ==="
          echo "Repository : ${env.GITOPS_REPO} (${env.GITOPS_BRANCH})"
          echo "Values     : ${env.GITOPS_VALUES}"
          echo "Image      : ${env.IMAGE_APP}:${env.GITOPS_IMAGE_TAG}"

          dir('gitops-workspace') {
            deleteDir()

            withCredentials([sshUserPrivateKey(credentialsId: env.GITOPS_CRED_ID,
                                               keyFileVariable: 'GITOPS_SSH_KEY',
                                               usernameVariable: 'GITOPS_SSH_USER')]) {

              withEnv(["GP_REPO=${env.IMAGE_APP}", "GP_TAG=${env.GITOPS_IMAGE_TAG}"]) {
                sh '''
                  set -eu
                  export GIT_SSH_COMMAND="ssh -i '${GITOPS_SSH_KEY}' -o IdentitiesOnly=yes -o StrictHostKeyChecking=no"
                  git clone --branch "${GITOPS_BRANCH}" "${GITOPS_REPO}" .
                  git config user.email "ci@jenkins"
                  git config user.name "Jenkins CI"

                  test -f "${GITOPS_VALUES}" || { echo "ERROR: ${GITOPS_VALUES} not found in the GitOps repository."; exit 1; }

                  # Rewrite `repository:` and `tag:` (2-space indent) inside the top-level  image:  block.
                  awk -v repo="${GP_REPO}" -v tag="${GP_TAG}" '
                    /^[A-Za-z]/ { inblk = ($0 ~ /^image:/) }
                    inblk && /^  repository:/ { print "  repository: " repo; next }
                    inblk && /^  tag:/        { print "  tag: \\"" tag "\\""; next }
                    { print }' "${GITOPS_VALUES}" > "${GITOPS_VALUES}.tmp" && mv "${GITOPS_VALUES}.tmp" "${GITOPS_VALUES}"

                  # Safety net: the image block must now carry the new tag, otherwise the values layout is not what we expect.
                  hits=$(grep -c "^  tag: \\"${GP_TAG}\\"" "${GITOPS_VALUES}" || true)
                  if [ "${hits}" -ne 1 ]; then
                    echo "ERROR: expected the image tag in ${GITOPS_VALUES} to be set to ${GP_TAG}, found ${hits} matches."
                    echo "The file needs a top-level  image:  block with 2-space-indented repository: and tag: keys."
                    exit 1
                  fi

                  echo "=== ${GITOPS_VALUES} after update ==="
                  git --no-pager diff -- "${GITOPS_VALUES}"
                '''

                def changed = sh(returnStatus: true, script: "git diff --quiet -- ${env.GITOPS_VALUES}")
                if (changed != 0) {
                  sh '''
                    set -eu
                    git add "${GITOPS_VALUES}"
                    git commit -m "Deploy patient-shifter ${GP_TAG}"
                    GIT_SSH_COMMAND="ssh -i '${GITOPS_SSH_KEY}' -o IdentitiesOnly=yes -o StrictHostKeyChecking=no" git push origin "${GITOPS_BRANCH}"
                  '''
                  echo "SUCCESS: GitOps repository updated to ${env.GITOPS_IMAGE_TAG}"
                  echo "Argo CD will sync it to k3s — the app will be at http://${env.K3S_NODE_IP}:3035"
                } else {
                  echo "No GitOps change required — ${env.GITOPS_VALUES} already contains ${env.GITOPS_IMAGE_TAG}."
                }
              }
            }
          }
        }
      }
    }

    /* ---------- 9) Cleanup local images after push ---------- */
    stage('Cleanup Local Images') {
      when { expression { return deployBranches().contains(env.BRANCH_NAME) } }
      steps {
        script {
          for (t in env.TAGS.split(',')) {
            sh "docker rmi ${env.IMAGE_APP}:${t.trim()} || true"
          }
          // This Jenkins host runs tight on disk: an unpruned builder cache grows a few GB per build and has
          // made Docker's image export fail. Losing layer-cache reuse is the right trade for reliability.
          sh 'docker image prune -af || true'
          sh 'docker builder prune -af || true'
          sh 'docker system df || true'
        }
      }
    }

    stage('Skip notice') {
      when { expression { return !deployBranches().contains(env.BRANCH_NAME) } }
      steps { echo "Only ${deployBranches().join(', ')} builds images. '${env.BRANCH_NAME}' ran tests and the source scan only." }
    }
  }

  post {
    always {
      sh 'docker logout ghcr.io || true'
      sh 'docker image prune -f || true'   // dangling layers from failed runs
    }
  }
}
