const test = require('node:test');
const assert = require('node:assert/strict');
const {
  BANK_ID,
  FREE_PARKING_ID,
  createGame,
  transfer,
  getTotalCash,
  formatMoney
} = require('../money.js');

test('creates a game for two to four players', () => {
  for (let count = 2; count <= 4; count += 1) {
    const names = Array.from({ length: count }, (_, index) => `Player ${index + 1}`);
    const game = createGame(names, 1500);
    assert.equal(game.players.length, count);
    assert.equal(game.freeParkingJackpot, 0);
    assert.equal(game.transactions.length, 0);
    assert.equal(getTotalCash(game), count * 1500);
    assert.ok(game.players.every((player) => player.balance === 1500));
    assert.equal(new Set(game.players.map((player) => player.color)).size, count);
  }
});

test('trims names and supplies defaults', () => {
  const game = createGame(['  Alice  ', ''], 1000);
  assert.equal(game.players[0].name, 'Alice');
  assert.equal(game.players[1].name, 'Player 2');
});

test('validates game setup', () => {
  assert.throws(() => createGame(['Alice'], 1500), /between two and four/);
  assert.throws(() => createGame(['A', 'B', 'C', 'D', 'E'], 1500), /between two and four/);
  assert.throws(() => createGame(['Alice', 'Bob'], -1), /whole number/);
  assert.throws(() => createGame(['Alice', 'Bob'], 10.5), /whole number/);
  assert.throws(() => createGame(['Alice', 'x'.repeat(31)], 1500), /30 characters/);
});

test('transfers money between players without mutating the previous state', () => {
  const game = createGame(['Alice', 'Bob'], 1500);
  const next = transfer(game, {
    fromId: 'player-1',
    toId: 'player-2',
    amount: 200,
    note: '  Rent  '
  });

  assert.equal(game.players[0].balance, 1500);
  assert.equal(game.players[1].balance, 1500);
  assert.equal(game.transactions.length, 0);
  assert.equal(next.players[0].balance, 1300);
  assert.equal(next.players[1].balance, 1700);
  assert.equal(getTotalCash(next), 3000);
  assert.equal(next.transactions.length, 1);
  assert.equal(next.transactions[0].note, 'Rent');
  assert.equal(next.transactions[0].amount, 200);
});

test('handles bank payments and collections', () => {
  const game = createGame(['Alice', 'Bob'], 1500);
  const afterPayment = transfer(game, {
    fromId: 'player-1',
    toId: BANK_ID,
    amount: 200
  });
  const afterCollection = transfer(afterPayment, {
    fromId: BANK_ID,
    toId: 'player-2',
    amount: 100
  });

  assert.equal(afterCollection.players[0].balance, 1300);
  assert.equal(afterCollection.players[1].balance, 1600);
  assert.equal(getTotalCash(afterCollection), 2900);
  assert.equal(afterCollection.transactions.length, 2);
});

test('accumulates and collects the Free Parking jackpot', () => {
  const game = createGame(['Alice', 'Bob'], 1500);
  const afterPlayerPayment = transfer(game, {
    fromId: 'player-1',
    toId: FREE_PARKING_ID,
    amount: 200,
    note: 'Tax'
  });
  const afterBankPayment = transfer(afterPlayerPayment, {
    fromId: BANK_ID,
    toId: FREE_PARKING_ID,
    amount: 50
  });
  const afterCollection = transfer(afterBankPayment, {
    fromId: FREE_PARKING_ID,
    toId: 'player-2',
    amount: 250,
    note: 'Landed on Free Parking'
  });

  assert.equal(game.freeParkingJackpot, 0);
  assert.equal(afterPlayerPayment.players[0].balance, 1300);
  assert.equal(afterPlayerPayment.freeParkingJackpot, 200);
  assert.equal(getTotalCash(afterPlayerPayment), 3000);
  assert.equal(afterBankPayment.freeParkingJackpot, 250);
  assert.equal(getTotalCash(afterBankPayment), 3050);
  assert.equal(afterBankPayment.transactions[1].toId, FREE_PARKING_ID);
  assert.equal(afterCollection.players[1].balance, 1750);
  assert.equal(afterCollection.freeParkingJackpot, 0);
  assert.equal(getTotalCash(afterCollection), 3050);
  assert.equal(afterCollection.transactions[2].fromId, FREE_PARKING_ID);
});

test('validates Free Parking jackpot collections', () => {
  const game = createGame(['Alice', 'Bob'], 100);
  const funded = transfer(game, {
    fromId: 'player-1',
    toId: FREE_PARKING_ID,
    amount: 100
  });

  assert.throws(() => transfer(game, {
    fromId: FREE_PARKING_ID,
    toId: 'player-2',
    amount: 100
  }), /empty/);
  assert.throws(() => transfer(funded, {
    fromId: FREE_PARKING_ID,
    toId: 'player-2',
    amount: 50
  }), /full/);
  assert.throws(() => transfer(funded, {
    fromId: FREE_PARKING_ID,
    toId: BANK_ID,
    amount: 100
  }), /only be collected by a player/);
  assert.equal(funded.freeParkingJackpot, 100);
});

test('rejects invalid transactions without changing balances', () => {
  const game = createGame(['Alice', 'Bob'], 100);
  const invalidTransactions = [
    { fromId: 'player-1', toId: 'player-2', amount: 0 },
    { fromId: 'player-1', toId: 'player-2', amount: -10 },
    { fromId: 'player-1', toId: 'player-2', amount: 10.5 },
    { fromId: 'player-1', toId: 'player-1', amount: 10 },
    { fromId: BANK_ID, toId: BANK_ID, amount: 10 },
    { fromId: 'missing', toId: 'player-2', amount: 10 },
    { fromId: 'player-1', toId: 'player-2', amount: 101 },
    { fromId: 'player-1', toId: 'player-2', amount: 10, note: 'x'.repeat(81) }
  ];

  for (const details of invalidTransactions) {
    assert.throws(() => transfer(game, details));
  }
  assert.deepEqual(game, createGame(['Alice', 'Bob'], 100));
});

test('formats whole-dollar balances', () => {
  assert.equal(formatMoney(1500), '$1,500');
  assert.equal(formatMoney(0), '$0');
});
