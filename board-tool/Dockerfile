# Board Connect (https://docs.dev.board.fun/tools/board-connect) in a container, so nothing is installed on the computer.
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
# The installer checks the download against Board's published checksums and stops on a mismatch.
RUN curl -fsSL https://dev.board.fun/connect/install -o /tmp/install.sh && HOME=/opt sh /tmp/install.sh && mv /opt/.local/bin/board-connect /usr/local/bin/ && rm /tmp/install.sh
ENV XDG_CONFIG_HOME=/config HOME=/tmp
ENTRYPOINT ["board-connect"]
