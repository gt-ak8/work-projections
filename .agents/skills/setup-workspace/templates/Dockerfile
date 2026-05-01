FROM node:20

ARG TZ
ENV TZ="$TZ"


# Install dev tools, firewall utilities, and language-specific dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
  less \
  git \
  procps \
  sudo \
  fzf \
  zsh \
  man-db \
  unzip \
  gnupg2 \
  gh \
  iptables \
  ipset \
  iproute2 \
  dnsutils \
  aggregate \
  jq \
  nano \
  vim \
  locales \
  ncurses-term \
  && apt-get clean && rm -rf /var/lib/apt/lists/*

# Generate UTF-8 locale
RUN sed -i '/en_US.UTF-8/s/^# //g' /etc/locale.gen && locale-gen
ENV LANG=en_US.UTF-8
ENV LC_ALL=en_US.UTF-8

# --- LANGUAGE RUNTIMES ---
# Install the project's primary language runtime here.
# Examples:
#   JDK via Adoptium API (architecture-aware):
#     RUN ARCH=$(dpkg --print-architecture) && ...
#   Python via deadsnakes PPA:
#     RUN add-apt-repository ppa:deadsnakes/ppa && apt-get install python3.12
#   Go via official tarball:
#     RUN curl -fsSL https://go.dev/dl/go1.23.linux-amd64.tar.gz | tar -C /usr/local -xzf -

# --- TASK RUNNERS ---
# Install task runners detected in the project.
# Example for just CLI:
#   RUN curl --proto '=https' --tlsv1.2 -sSf https://just.systems/install.sh | bash -s -- --to /usr/local/bin

# Ensure default node user has access to /usr/local/share
RUN mkdir -p /usr/local/share/npm-global && \
    chown -R node:node /usr/local/share

ARG USERNAME=node

# Persist command history
RUN SNIPPET="export PROMPT_COMMAND='history -a' && export HISTFILE=/commandhistory/.bash_history" \
    && mkdir /commandhistory \
    && touch /commandhistory/.bash_history \
    && chown -R $USERNAME /commandhistory

ENV DEVCONTAINER=true

# Create workspace and config directories
RUN mkdir -p /workspace /home/$USERNAME/.claude /home/$USERNAME/.gradle && \
    chown -R $USERNAME:$USERNAME /workspace /home/$USERNAME/.claude /home/$USERNAME/.gradle

# Default user-level CLAUDE.md staged outside the .claude volume; copied into
# place by postCreateCommand so it survives volume-shadowing on first mount.
COPY claude-user-memory.md /usr/local/share/claude/CLAUDE.md

WORKDIR /workspace

# Install git-delta
ARG GIT_DELTA_VERSION=0.18.2
RUN ARCH=$(dpkg --print-architecture) && \
    wget "https://github.com/dandavison/delta/releases/download/${GIT_DELTA_VERSION}/git-delta_${GIT_DELTA_VERSION}_${ARCH}.deb" && \
    dpkg -i "git-delta_${GIT_DELTA_VERSION}_${ARCH}.deb" && \
    rm "git-delta_${GIT_DELTA_VERSION}_${ARCH}.deb"

# Install Starship prompt
RUN curl -fsSL https://starship.rs/install.sh | sh -s -- --yes

# Set zsh as login shell and switch to non-root user
RUN chsh -s /bin/zsh $USERNAME
USER $USERNAME

ENV NPM_CONFIG_PREFIX=/usr/local/share/npm-global
ENV PATH=$PATH:/usr/local/share/npm-global/bin:/home/node/.local/bin
ENV SHELL=/bin/zsh
ENV EDITOR=nano
ENV VISUAL=nano

# Pin GitHub SSH host keys from api.github.com/meta (authenticated TLS source) so
# first-time `git`/`ssh` to github.com does not prompt for TOFU acceptance.
RUN mkdir -p /home/$USERNAME/.ssh && chmod 700 /home/$USERNAME/.ssh && \
    curl -fsSL https://api.github.com/meta | jq -r '.ssh_keys[] | "github.com \(.)"' > /home/$USERNAME/.ssh/known_hosts && \
    chmod 644 /home/$USERNAME/.ssh/known_hosts

# Set up zsh config
RUN cat > /home/$USERNAME/.zshrc <<'ZSHRC'
export LANG='en_US.UTF-8'
export LC_ALL='en_US.UTF-8'
export PATH="$HOME/.local/bin:$PATH"

# Fall back to xterm-256color if the terminal's terminfo is not installed
if ! infocmp "$TERM" &>/dev/null; then
  export TERM=xterm-256color
fi
export HISTFILE=/commandhistory/.zsh_history
export HISTSIZE=10000
export SAVEHIST=10000
setopt SHARE_HISTORY HIST_IGNORE_DUPS HIST_IGNORE_SPACE

# fzf
source /usr/share/doc/fzf/examples/key-bindings.zsh
source /usr/share/doc/fzf/examples/completion.zsh

# Starship prompt
eval "$(starship init zsh)"

# Claude Code: enable bypass-permissions as a Shift+Tab option (without making
# it the startup default). The container is the trust boundary (firewall,
# isolated network), so it's safe to surface bypass mode in-session. Use
# `\claude` or `command claude` to launch without the flag.
alias claude='claude --allow-dangerously-skip-permissions'
ZSHRC

# Install Claude Code (native installer, with retry for flaky downloads)
RUN for i in 1 2 3; do curl -fsSL https://claude.ai/install.sh | bash && break || sleep 5; done

# Set up firewall script
COPY init-firewall.sh /usr/local/bin/
USER root
RUN chmod +x /usr/local/bin/init-firewall.sh && \
    echo "$USERNAME ALL=(ALL) NOPASSWD: ALL" > /etc/sudoers.d/$USERNAME && \
    chmod 0440 /etc/sudoers.d/$USERNAME
USER $USERNAME
