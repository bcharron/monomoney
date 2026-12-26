(function () {
  const {
    BANK_ID,
    PLAYER_COLORS,
    createGame,
    getPlayer,
    transfer,
    getTotalCash,
    formatMoney
  } = window.MonoMoney;

  const elements = {
    setupScreen: document.getElementById('setup-screen'),
    gameScreen: document.getElementById('game-screen'),
    setupForm: document.getElementById('setup-form'),
    playerCount: document.getElementById('player-count'),
    startingBalance: document.getElementById('starting-balance'),
    playerNameFields: document.getElementById('player-name-fields'),
    setupError: document.getElementById('setup-error'),
    newGameButton: document.getElementById('new-game-button'),
    gameSubtitle: document.getElementById('game-subtitle'),
    totalCash: document.getElementById('total-cash'),
    transactionCount: document.getElementById('transaction-count'),
    playersGrid: document.getElementById('players-grid'),
    transactionForm: document.getElementById('transaction-form'),
    fromPlayer: document.getElementById('from-player'),
    toPlayer: document.getElementById('to-player'),
    transactionAmount: document.getElementById('transaction-amount'),
    transactionNote: document.getElementById('transaction-note'),
    transactionError: document.getElementById('transaction-error'),
    undoButton: document.getElementById('undo-button'),
    ledger: document.getElementById('ledger'),
    toast: document.getElementById('toast')
  };

  let game = null;
  let undoStack = [];
  let toastTimer;

  function renderPlayerNameFields() {
    const existingNames = Array.from(elements.playerNameFields.querySelectorAll('input')).map((input) => input.value);
    const count = Number(elements.playerCount.value);
    elements.playerNameFields.replaceChildren();

    for (let index = 0; index < count; index += 1) {
      const wrapper = document.createElement('div');
      wrapper.className = 'player-name-field';
      wrapper.innerHTML = `
        <span class="player-swatch" aria-hidden="true"></span>
        <label class="field">
          <span>Player ${index + 1}</span>
          <input type="text" maxlength="30" data-player-name required>
        </label>
      `;
      const swatch = wrapper.querySelector('.player-swatch');
      const input = wrapper.querySelector('input');
      swatch.style.backgroundColor = PLAYER_COLORS[index];
      input.value = existingNames[index] || `Player ${index + 1}`;
      input.setAttribute('aria-label', `Player ${index + 1} name`);
      elements.playerNameFields.append(wrapper);
    }
  }

  function populateTransactionSelects() {
    const accounts = [
      ...game.players.map((player) => ({ id: player.id, name: player.name })),
      { id: BANK_ID, name: 'Bank' }
    ];

    for (const select of [elements.fromPlayer, elements.toPlayer]) {
      select.replaceChildren();
      for (const account of accounts) {
        const option = document.createElement('option');
        option.value = account.id;
        option.textContent = account.name;
        select.append(option);
      }
    }

    elements.fromPlayer.value = game.players[0].id;
    elements.toPlayer.value = BANK_ID;
  }

  function renderPlayers() {
    elements.playersGrid.dataset.count = String(game.players.length);
    elements.playersGrid.replaceChildren();

    game.players.forEach((player, index) => {
      const card = document.createElement('article');
      card.className = 'player-card';
      card.style.setProperty('--player-color', player.color);
      card.innerHTML = `
        <div class="player-card-top">
          <span class="player-avatar" aria-hidden="true"></span>
          <span class="player-label">PLAYER</span>
        </div>
        <h3></h3>
        <p class="player-balance"></p>
        <div class="player-card-actions">
          <button class="button button-small button-soft" type="button" data-action="pay">Pay bank</button>
          <button class="button button-small button-soft" type="button" data-action="collect">Collect</button>
        </div>
      `;
      card.querySelector('.player-avatar').textContent = String(index + 1);
      card.querySelector('.player-label').textContent = `PLAYER ${index + 1}`;
      card.querySelector('h3').textContent = player.name;
      card.querySelector('.player-balance').textContent = formatMoney(player.balance);
      card.querySelectorAll('button').forEach((button) => {
        button.dataset.playerId = player.id;
      });
      elements.playersGrid.append(card);
    });
  }

  function accountName(accountId) {
    return accountId === BANK_ID ? 'Bank' : getPlayer(game, accountId).name;
  }

  function transactionTitle(transaction) {
    const fromName = accountName(transaction.fromId);
    const toName = accountName(transaction.toId);
    if (transaction.fromId === BANK_ID) {
      return `${toName} collected from the bank`;
    }
    if (transaction.toId === BANK_ID) {
      return `${fromName} paid the bank`;
    }
    return `${fromName} paid ${toName}`;
  }

  function renderLedger() {
    elements.ledger.replaceChildren();
    if (game.transactions.length === 0) {
      elements.ledger.innerHTML = `
        <div class="empty-ledger">
          <span class="empty-ledger-icon" aria-hidden="true">$</span>
          <h3>No transactions yet</h3>
          <p>Payments and transfers will appear here.</p>
        </div>
      `;
      return;
    }

    const timeFormatter = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit'
    });

    for (const transaction of [...game.transactions].reverse()) {
      const entry = document.createElement('article');
      entry.className = 'ledger-entry';

      const icon = document.createElement('span');
      icon.className = 'ledger-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = transaction.fromId === BANK_ID ? '↓' : transaction.toId === BANK_ID ? '↑' : '→';

      const details = document.createElement('div');
      details.className = 'ledger-details';
      const title = document.createElement('strong');
      title.textContent = transactionTitle(transaction);
      const meta = document.createElement('span');
      const note = transaction.note ? `${transaction.note} · ` : '';
      meta.textContent = `${note}${timeFormatter.format(new Date(transaction.createdAt))}`;
      details.append(title, meta);

      const amount = document.createElement('span');
      amount.className = 'ledger-amount';
      if (transaction.fromId === BANK_ID) {
        amount.classList.add('credit');
        amount.textContent = `+${formatMoney(transaction.amount)}`;
      } else if (transaction.toId === BANK_ID) {
        amount.classList.add('debit');
        amount.textContent = `−${formatMoney(transaction.amount)}`;
      } else {
        amount.textContent = formatMoney(transaction.amount);
      }

      entry.append(icon, details, amount);
      elements.ledger.append(entry);
    }
  }

  function renderGame() {
    elements.gameSubtitle.textContent = `${game.players.length} players · ${formatMoney(game.startingBalance)} starting cash each`;
    elements.totalCash.textContent = formatMoney(getTotalCash(game));
    elements.transactionCount.textContent = String(game.transactions.length);
    elements.undoButton.disabled = undoStack.length === 0;
    renderPlayers();
    renderLedger();
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add('show');
    toastTimer = window.setTimeout(() => {
      elements.toast.classList.remove('show');
    }, 2400);
  }

  function startGame(names, startingBalance) {
    game = createGame(names, startingBalance);
    undoStack = [];
    elements.setupError.textContent = '';
    elements.transactionError.textContent = '';
    elements.transactionForm.reset();
    elements.setupScreen.classList.add('hidden');
    elements.gameScreen.classList.remove('hidden');
    elements.newGameButton.classList.remove('hidden');
    populateTransactionSelects();
    renderGame();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  elements.playerCount.addEventListener('change', renderPlayerNameFields);

  elements.setupForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const names = Array.from(elements.playerNameFields.querySelectorAll('input')).map((input) => input.value);
    try {
      startGame(names, Number(elements.startingBalance.value));
    } catch (error) {
      elements.setupError.textContent = error.message;
    }
  });

  elements.playersGrid.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || !game) {
      return;
    }
    if (button.dataset.action === 'pay') {
      elements.fromPlayer.value = button.dataset.playerId;
      elements.toPlayer.value = BANK_ID;
    } else {
      elements.fromPlayer.value = BANK_ID;
      elements.toPlayer.value = button.dataset.playerId;
    }
    elements.transactionError.textContent = '';
    elements.transactionAmount.focus();
    elements.transactionForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  elements.transactionForm.addEventListener('submit', (event) => {
    event.preventDefault();
    elements.transactionError.textContent = '';
    const amount = Number(elements.transactionAmount.value);
    try {
      const nextGame = transfer(game, {
        fromId: elements.fromPlayer.value,
        toId: elements.toPlayer.value,
        amount,
        note: elements.transactionNote.value
      });
      undoStack.push(game);
      game = nextGame;
      elements.transactionAmount.value = '';
      elements.transactionNote.value = '';
      renderGame();
      showToast(`${formatMoney(amount)} transaction complete.`);
    } catch (error) {
      elements.transactionError.textContent = error.message;
    }
  });

  elements.undoButton.addEventListener('click', () => {
    if (undoStack.length === 0) {
      return;
    }
    game = undoStack.pop();
    renderGame();
    showToast('Last transaction undone.');
  });

  elements.newGameButton.addEventListener('click', () => {
    if (game && game.transactions.length > 0 && !window.confirm('Start a new game? Current balances and history will be lost.')) {
      return;
    }
    game = null;
    undoStack = [];
    elements.setupForm.reset();
    elements.setupError.textContent = '';
    elements.transactionError.textContent = '';
    elements.gameScreen.classList.add('hidden');
    elements.setupScreen.classList.remove('hidden');
    elements.newGameButton.classList.add('hidden');
    renderPlayerNameFields();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  renderPlayerNameFields();
})();
