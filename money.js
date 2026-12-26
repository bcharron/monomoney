(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.MonoMoney = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const BANK_ID = 'bank';
  const FREE_PARKING_ID = 'free-parking';
  const PLAYER_COLORS = ['#e76f51', '#2a9d8f', '#7c6ee6', '#e9b949'];

  function createGame(names, startingBalance = 1500) {
    if (!Array.isArray(names) || names.length < 2 || names.length > 4) {
      throw new Error('Choose between two and four players.');
    }
    if (!Number.isInteger(startingBalance) || startingBalance < 0) {
      throw new Error('Starting cash must be a whole number of zero or more.');
    }

    const players = names.map((name, index) => {
      if (typeof name !== 'string') {
        throw new Error('Player names must be text.');
      }
      const trimmedName = name.trim();
      if (trimmedName.length > 30) {
        throw new Error('Player names must be 30 characters or fewer.');
      }
      return {
        id: `player-${index + 1}`,
        name: trimmedName || `Player ${index + 1}`,
        balance: startingBalance,
        color: PLAYER_COLORS[index]
      };
    });

    return {
      players,
      startingBalance,
      freeParkingJackpot: 0,
      transactions: []
    };
  }

  function getPlayer(game, playerId) {
    const player = game.players.find((candidate) => candidate.id === playerId);
    if (!player) {
      throw new Error('Choose a valid player.');
    }
    return player;
  }

  function transfer(game, details) {
    const { fromId, toId, amount } = details;
    const note = typeof details.note === 'string' ? details.note.trim() : '';

    if (fromId === toId) {
      throw new Error('Choose two different accounts.');
    }
    if (fromId === FREE_PARKING_ID && game.freeParkingJackpot === 0) {
      throw new Error('Free parking jackpot is empty.');
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new Error('Enter a whole-dollar amount greater than zero.');
    }
    if (note.length > 80) {
      throw new Error('Notes must be 80 characters or fewer.');
    }
    if (fromId === FREE_PARKING_ID && toId === BANK_ID) {
      throw new Error('Free parking jackpot can only be collected by a player.');
    }
    if (fromId === FREE_PARKING_ID && amount !== game.freeParkingJackpot) {
      throw new Error(`Collect the full ${formatMoney(game.freeParkingJackpot)} Free Parking jackpot.`);
    }

    const from = fromId === BANK_ID || fromId === FREE_PARKING_ID ? null : getPlayer(game, fromId);
    const to = toId === BANK_ID || toId === FREE_PARKING_ID ? null : getPlayer(game, toId);
    if (from && from.balance < amount) {
      throw new Error(`${from.name} doesn’t have enough money.`);
    }

    const players = game.players.map((player) => ({ ...player }));
    const nextFrom = fromId === BANK_ID || fromId === FREE_PARKING_ID ? null : players.find((player) => player.id === fromId);
    const nextTo = toId === BANK_ID || toId === FREE_PARKING_ID ? null : players.find((player) => player.id === toId);
    if (nextFrom) {
      nextFrom.balance -= amount;
    }
    if (nextTo) {
      nextTo.balance += amount;
    }

    const jackpotDelta = toId === FREE_PARKING_ID ? amount : fromId === FREE_PARKING_ID ? -amount : 0;
    const freeParkingJackpot = game.freeParkingJackpot + jackpotDelta;
    const transaction = {
      id: game.transactions.length + 1,
      fromId,
      toId,
      amount,
      note,
      createdAt: new Date().toISOString()
    };

    return {
      ...game,
      players,
      freeParkingJackpot,
      transactions: [...game.transactions, transaction]
    };
  }

  function getTotalCash(game) {
    return game.players.reduce((total, player) => total + player.balance, game.freeParkingJackpot);
  }

  function formatMoney(amount) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0
    }).format(amount);
  }

  return {
    BANK_ID,
    FREE_PARKING_ID,
    PLAYER_COLORS,
    createGame,
    getPlayer,
    transfer,
    getTotalCash,
    formatMoney
  };
});
