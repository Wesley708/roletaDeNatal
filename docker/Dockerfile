FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive \
    BLENDER_VERSION=4.2.3 \
    BLENDER_MAJOR=4.2 \
    PATH="/opt/blender:/root/.local/bin:${PATH}"

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    xz-utils \
    libx11-6 \
    libxi6 \
    libxxf86vm1 \
    libxfixes3 \
    libxrender1 \
    libgl1 \
    libglu1-mesa \
    libsm6 \
    libice6 \
    libxkbcommon0 \
    && rm -rf /var/lib/apt/lists/*

# Instala Blender 4.2 LTS headless
RUN curl -fsSL "https://download.blender.org/release/Blender${BLENDER_MAJOR}/blender-${BLENDER_VERSION}-linux-x64.tar.xz" -o /tmp/blender.tar.xz \
    && mkdir -p /opt/blender \
    && tar -xf /tmp/blender.tar.xz -C /opt/blender --strip-components=1 \
    && rm /tmp/blender.tar.xz

# Instala uv e o servidor MCP oficial para Blender (blender-mcp)
RUN curl -LsSf https://astral.sh/uv/install.sh | sh \
    && uv tool install blender-mcp

WORKDIR /workspace
COPY generate_die_bpy.py /workspace/generate_die_bpy.py
RUN mkdir -p /output

EXPOSE 9876

# Gera o dado 3D em GLB na inicialização e mantém o servidor MCP pronto
CMD ["sh", "-c", "blender --background --python /workspace/generate_die_bpy.py && uvx blender-mcp"]
