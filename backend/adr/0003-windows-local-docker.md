# 0003: Local Docker on Windows

Status: Accepted.

The owner requested Docker without a graphical interface. Use Docker Engine and the Compose plugin in Ubuntu 24.04 under WSL 2. Docker Desktop is not installed.

The backend and frontend toolchains run on Windows. The existing test runners start the Docker CLI as a subprocess. A small Windows executable delegates those arguments to the real Docker CLI in WSL. It forwards the Compose project and port variables through WSLENV. This avoids a TCP listener for the Docker daemon and does not add an SSH service. The adapter is local development tooling, not part of the production image.

WSL can stop when it has no active Windows client, even while systemd services exist. A hidden WSL sleep process keeps this local environment active. Startup records its PID. No terminal window is opened. Web application processes are also recorded with their start times so the stop command does not kill a reused PID.

Prisma migrate dev refused the agent terminal as non-interactive. The initial local database had no user data. After attempting the normal command, Prisma migrate diff generated the schema change from the configured datasource to the project schema. Prisma migrate deploy applied that generated migration. No migration SQL was handwritten.
