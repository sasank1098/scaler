# Deployment report

The repository target is https://github.com/sasank1098/scaler. The [public HTTPS demo](https://allocated-tape-minerals-rick.trycloudflare.com) was verified on 30 November 2026.

The demo runs in a separate Node.js container with a dedicated, persistent SQLite volume. A Cloudflare Quick Tunnel provides HTTPS. The public application was verified with the home page, health endpoint, Secure session cookie, seeded discrepancy, and a fictional payment and acknowledgment. No hosting fees were incurred. The hostname can change after tunnel recreation and the demo depends on this host staying online. For a fixed hackathon link, use an authenticated host with a persistent volume. [Cloudflare Quick Tunnel limits](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

The app container is `shramvaani-public-app` and the tunnel container is `shramvaani-https`. To close public access while preserving the database, run `docker stop shramvaani-https`. A later tunnel start can assign a new URL.

| Option | Fit for this build |
|---|---|
| Render | Docker and HTTPS. Free web services use ephemeral storage. A persistent SQLite deployment requires a plan that supports disks. [Render free service limits](https://render.com/docs/free) |
| Railway | Docker hosting and volumes fit the single-instance design. Check available account credits and usage limits before provisioning. [Railway pricing](https://railway.com/pricing) |
| Fly.io | A single Machine can mount a local persistent volume. Instances and volumes require a cost review. [Fly Volumes](https://fly.io/volumes/) |
| Google Cloud Run | HTTPS and containers fit an ephemeral demo. The instance filesystem is in-memory, so persistence requires an architectural change. [Cloud Run container contract](https://cloud.google.com/run/docs/container-contract) |
| EC2 or Lightsail | A single Linux VM with a persistent disk can run Compose behind HTTPS. Requires an authenticated account and a resource-cost review. [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/) |
| AWS Lambda | The current long-running HTTP server and persistent SQLite layout do not match Lambda's execution and local storage model. [Lambda ephemeral storage](https://docs.aws.amazon.com/lambda/latest/dg/configuration-ephemeral-storage.html) |

Use a single Linux container with a writable volume and HTTPS termination. Browser speech keeps recognition CPU and model storage off the host. A starting allocation of 512 MB RAM is an estimate that requires load testing. No paid resources were provisioned.
