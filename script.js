const PAYOUTS = { "3x": 10, "2x_High": 1.5, "2x_Mid": 0.8, "2x_Low": 0.5 };

// Audio setup with a helper function to handle restarting
const sounds = {
    button: new Audio('button.mp3'),
    rolling: new Audio('rolling.mp3'),
    winner: new Audio('winner.mp3'),
    claim: new Audio('claim.mp3'),
    jackpot: new Audio('jackpot.mp3'),
    loss: new Audio('loss.mp3')
};

function playSound(name) {
    if (sounds[name]) {
        sounds[name].pause();
        sounds[name].currentTime = 0;
        sounds[name].play().catch(e => console.log("Audio play blocked by browser"));
    }
}

let balance    = 100.00;
let currentBet = 5.00; 
let isSpinning = false;
let isCounting = false;
let needsSave  = false;
let pendingWin = 0;

Gamplo.onReady(async () => {
    const player = Gamplo.getPlayer();
    if (player) {
        document.getElementById('p-name').textContent = player.displayName;
        const save = await Gamplo.getSave();
        if (save && save.balance) balance = save.balance;
    }
    createLossDots(); 
    updateUI();
});

function createLossDots() {
    const container = document.getElementById('loss-dots-container');
    if (!container) return;
    container.innerHTML = ''; 
    for (let i = 0; i < 100; i++) {
        const dot = document.createElement('div');
        dot.className = 'loss-dot';
        dot.style.top = Math.random() * 100 + '%';
        dot.style.left = Math.random() * 100 + '%';
        const duration = 0.6 + Math.random() * 2;
        const delay = Math.random() * 4;
        dot.style.animationDuration = `${duration}s`;
        dot.style.animationDelay = `-${delay}s`; 
        container.appendChild(dot);
    }
}

async function spin() {
    if (isSpinning || balance < currentBet || pendingWin > 0) return;

    playSound('rolling');

    const riskFactor = currentBet / balance; 
    isSpinning = true;
    balance -= currentBet;
    needsSave = true;
    updateUI();

    const machine = document.getElementById('machine-body');
    const status  = document.getElementById('status-text');
    
    machine.classList.remove('is-winner', 'is-loss', 'is-rolling');
    machine.classList.add('is-rolling');
    status.textContent = "ROLLING";

    let resultOutcome = "loss";
    const roll = Math.random();
    
    let jackpotProb = Math.max(0.005, 0.08 - (riskFactor * 0.15)); 
    let winProb = Math.min(0.92, 0.40 + (riskFactor * 0.50)); 

    if (roll < jackpotProb) {
        resultOutcome = "jackpot";
    } else if (roll < jackpotProb + winProb) {
        resultOutcome = "win";
    } else {
        resultOutcome = "loss";
    }

    await new Promise(resolve => setTimeout(resolve, 2000));

    sounds.rolling.pause(); 
    machine.classList.remove('is-rolling');
    evaluateResult(resultOutcome, riskFactor);
    isSpinning = false;
    updateUI();
}

function evaluateResult(outcome, riskFactor) {
    const status = document.getElementById('status-text');
    const machine = document.getElementById('machine-body');
    
    if (outcome === "jackpot") {
        playSound('jackpot');
        processPayout(currentBet * PAYOUTS["3x"], "JACKPOT!");
    } else if (outcome === "win") {
        playSound('winner');
        const rand = Math.random();
        let multi;
        if (riskFactor > 0.4) {
             multi = rand > 0.95 ? PAYOUTS["2x_High"] : (rand > 0.5 ? PAYOUTS["2x_Mid"] : PAYOUTS["2x_Low"]);
        } else {
             multi = rand > 0.6 ? PAYOUTS["2x_High"] : (rand > 0.3 ? PAYOUTS["2x_Mid"] : PAYOUTS["2x_Low"]);
        }
        processPayout(currentBet * multi, "WINNER!");
    } else {
        playSound('loss');
        machine.classList.add('is-loss');
        status.textContent = "Better Luck Next Time!";
    }
}

function processPayout(amount, msg) {
    pendingWin = amount;
    isCounting = true;
    const status  = document.getElementById('status-text');
    const counter = document.getElementById('payout-counter');
    const machine = document.getElementById('machine-body');
    
    status.textContent = msg;
    machine.classList.add('is-winner');
    updateUI();

    let current = 0;
    const step = amount / 40;
    const timer = setInterval(() => {
        current = Math.min(current + step, amount);
        counter.textContent = `+$${current.toFixed(2)}`;
        if (current >= amount) {
            clearInterval(timer);
            isCounting = false;
            updateUI(); 
        }
    }, 30);
}

function updateUI() {
    document.getElementById('balance-display').textContent = balance.toFixed(2);
    document.getElementById('current-bet-display').textContent = currentBet.toFixed(2);
    const btn = document.getElementById('spin-btn');
    const label = btn.querySelector('.btn-label');
    const sub = btn.querySelector('.btn-sub');

    if (pendingWin > 0) {
        btn.classList.add('claim-mode');
        label.textContent = "CLAIM";
        sub.textContent   = `Collect $${pendingWin.toFixed(2)}`;
        btn.disabled = isCounting; 
    } else {
        btn.classList.remove('claim-mode');
        label.textContent = "SPIN";
        sub.textContent   = `$${currentBet.toFixed(2)} per play`;
        btn.disabled = (balance < currentBet || isSpinning);
    }
}

document.querySelectorAll('.bet-ctrl').forEach(b => {
    b.addEventListener('click', (e) => {
        if (isSpinning || pendingWin > 0) return;
        
        playSound('button');

        const v = parseInt(e.currentTarget.dataset.val);
        if (e.currentTarget.dataset.action === 'add') currentBet += v;
        else currentBet = Math.max(5, currentBet - v);
        updateUI();
    });
});

document.getElementById('spin-btn').addEventListener('click', () => {
    if (pendingWin > 0) {
        if (isCounting) return;
        
        playSound('claim');

        balance += pendingWin;
        pendingWin = 0;
        needsSave = true;
        document.getElementById('payout-counter').textContent = "";
        document.getElementById('status-text').textContent = "READY";
        document.getElementById('machine-body').classList.remove('is-winner', 'is-loss');
        updateUI();
    } else {
        document.getElementById('machine-body').classList.remove('is-loss');
        spin();
    }
});

setInterval(async () => {
    if (needsSave && Gamplo.isReady() && Gamplo.getPlayer()) {
        await Gamplo.setSave({ balance });
        needsSave = false;
    }
}, 30000);