# How the replica plan works

Open [05-autoscaling.yaml](05-autoscaling.yaml) first. Two HorizontalPodAutoscalers independently target the app Deployment and worker Deployment. When average CPU use exceeds 65% of the requested CPU, the controller can add up to two replicas per 30 seconds. Scale-down waits 180 seconds, then removes at most one replica per minute.

| Role | Minimum | Maximum | What each replica runs |
| --- | --- | --- | --- |
| App | 2 | 5 | Next.js plus a loopback NestJS API, with no embedded worker |
| Worker | 1 | 4 | BullMQ with concurrency two, independent of web traffic |
| PostgreSQL and Redis | 1 each | 1 each | Separate private StatefulSets and persistent volumes |

A schema Job runs before either Deployment. App startup serializes seeding with a PostgreSQL advisory lock. All replicas share the same queue and database. Replaying two jobs is a correctness demonstration. Two jobs by themselves are unlikely to trigger CPU scaling.

## What was validated

Kubeconform validated all 15 resources against Kubernetes 1.33 schemas. A separate Docker exercise ran the migration, two app instances and two workers, verified one seed, and polled a job through a different instance. See [replica results](../../evidence/replicas.json). A live cluster scale-out is unverified. The local startup command uses Compose.

## Use in an isolated test cluster

These files need an existing Kubernetes cluster with Metrics Server, a NetworkPolicy-capable CNI, and a default storage class. The manifests include no public Ingress or LoadBalancer. Only use a cluster approved for this disposable demo. Verify the current kubectl context and the namespace first. Run from the project root.

1. Build `docker build -t milepost-private:approvals-v2 .` on x86-64 Linux. Import the image into the test cluster’s local node image stores, for example `kind load docker-image milepost-private:approvals-v2 --name YOUR_TEST_CLUSTER` for an existing kind cluster. The project requires no public registry.
2. Verify metrics and create the dedicated namespace, service account and restrictions.
3. Supply the namespace-scoped Secret below once. Use the same random hex password in both keys. Keep the Secret outside source control.

```sh
kubectl config current-context
kubectl top nodes
kubectl apply -f infra/kubernetes/00-namespace.yaml
python3 - <<'PY' | kubectl create -f -
import json, secrets
password = secrets.token_hex(32)
print(json.dumps(dict(apiVersion="v1",kind="Secret",
    metadata=dict(name="milepost-db",namespace="milepost-demo"),
    stringData=dict(password=password,url=f"postgresql://miles:{password}@db:5432/miles"))))
PY
```

4. Start the storage, migration and compute roles in order. Wait for the migration before starting the app and workers.

```sh
kubectl apply -f infra/kubernetes/01-storage.yaml
kubectl -n milepost-demo rollout status statefulset/db
kubectl -n milepost-demo rollout status statefulset/redis
kubectl apply -f infra/kubernetes/02-migrate.yaml
kubectl -n milepost-demo wait --for=condition=complete job/milepost-schema-v2 --timeout=180s
kubectl apply -f infra/kubernetes/03-app.yaml
kubectl apply -f infra/kubernetes/04-worker.yaml
kubectl apply -f infra/kubernetes/05-autoscaling.yaml
kubectl -n milepost-demo rollout status deployment/app
kubectl -n milepost-demo rollout status deployment/worker
kubectl -n milepost-demo get hpa,pods
```

5. Watch scaling in a separate terminal with `kubectl -n milepost-demo get hpa --watch`. If CPU shows unknown, check Metrics Server, pod readiness and resource requests. For loopback testing use `kubectl -n milepost-demo port-forward --address 127.0.0.1 service/milepost 18337:3000` and open http://127.0.0.1:18337/?guide=1. The app accepts only its approved loopback host headers. A port forward targets a single pod. This exercise does not provision nodes, make storage highly available, or expose the service publicly.
