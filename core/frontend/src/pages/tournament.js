import { apiFetch } from '../services/API.js';
import appState from '../services/State.js';

const template = document.createElement('template');
template.innerHTML = /*html*/ `
<div id="tournament-page" class="tournament-page">
    <div class="container">
        <header-bar></header-bar>
        <div class="tournament-content">
            <h1 class="tournament-title">Tournament Mode</h1>

            <div class="player-setup" style="display:flex;gap:0.75rem;flex-wrap:wrap;justify-content:center;align-items:center;margin-bottom:1.5rem;padding:1rem;background:rgba(25,38,72,0.68);border:1px solid rgba(135,205,234,0.24);border-radius:14px;">
                <input id="alias1" type="text" maxlength="24" placeholder="Player 1" style="padding:0.5rem 0.75rem;border-radius:8px;border:1px solid rgba(135,205,234,0.3);background:rgba(14,12,40,0.7);color:#fff;" />
                <input id="alias2" type="text" maxlength="24" placeholder="Player 2" style="padding:0.5rem 0.75rem;border-radius:8px;border:1px solid rgba(135,205,234,0.3);background:rgba(14,12,40,0.7);color:#fff;" />
                <input id="alias3" type="text" maxlength="24" placeholder="Player 3" style="padding:0.5rem 0.75rem;border-radius:8px;border:1px solid rgba(135,205,234,0.3);background:rgba(14,12,40,0.7);color:#fff;" />
                <input id="alias4" type="text" maxlength="24" placeholder="Player 4" style="padding:0.5rem 0.75rem;border-radius:8px;border:1px solid rgba(135,205,234,0.3);background:rgba(14,12,40,0.7);color:#fff;" />
                <button id="apply-players-btn" class="play-match-btn" style="margin:0;">Create Server Bracket</button>
            </div>

            <div class="tournament-bracket">
                <div class="round-labels">
                    <div class="round-label">Semifinals</div>
                    <div class="round-label">Final</div>
                    <div class="round-label">Champion</div>
                </div>

                <div class="bracket-container">
                    <div class="bracket-round semifinals">
                        <div class="match-card" id="semifinal1">
                            <div class="match-header">Semifinal 1</div>
                            <div class="match-players">
                                <div class="player" id="player1">Player 1</div>
                                <div class="vs-label">VS</div>
                                <div class="player" id="player2">Player 2</div>
                            </div>
                            <button class="play-match-btn" id="play-semifinal1-btn">Play Match</button>
                            <div class="match-result" id="semifinal1-result"></div>
                        </div>

                        <div class="match-card" id="semifinal2">
                            <div class="match-header">Semifinal 2</div>
                            <div class="match-players">
                                <div class="player" id="player3">Player 3</div>
                                <div class="vs-label">VS</div>
                                <div class="player" id="player4">Player 4</div>
                            </div>
                            <button class="play-match-btn" id="play-semifinal2-btn">Play Match</button>
                            <div class="match-result" id="semifinal2-result"></div>
                        </div>
                    </div>

                    <div class="bracket-round final">
                        <div class="match-card" id="final-match">
                            <div class="match-header">Final Match</div>
                            <div class="match-players">
                                <div class="player" id="semifinal1-winner">TBD</div>
                                <div class="vs-label">VS</div>
                                <div class="player" id="semifinal2-winner">TBD</div>
                            </div>
                            <button class="play-match-btn" id="play-final-btn" disabled>Play Final</button>
                            <div class="match-result" id="final-result"></div>
                        </div>
                    </div>

                    <div class="bracket-round champion">
                        <div class="champion-card" id="champion-display">
                            <div class="champion-title">Tournament Champion</div>
                            <div class="champion-name" id="tournament-champion">TBD</div>
                        </div>
                    </div>
                </div>
            </div>

            <button id="backButton" class="back-button">
                <span class="button-text">Back to Game Selection</span>
            </button>
        </div>
    </div>
    <cloud-moving cloudCount="3"></cloud-moving>
</div>`;

class TournamentPage extends HTMLElement {
    constructor() {
        super();
        this.shadow = this.attachShadow({ mode: 'open' });
        const linkElem = document.createElement('link');
        linkElem.setAttribute('rel', 'stylesheet');
        linkElem.setAttribute('href', '/src/assets/style/tournament-page.css');
        this.shadow.appendChild(linkElem);
        this.tournament = null;
    }

    async connectedCallback() {
        this.shadow.appendChild(template.content.cloneNode(true));
        this.setupEventListeners();
        await this.loadFromServer();
    }

    async loadFromServer() {
        try {
            const res = await apiFetch('/api/tournaments/', { method: 'GET' });
            if (res.ok) {
                const list = await res.json();
                if (Array.isArray(list) && list.length > 0) {
                    this.tournament = list[0];
                }
            }
        } catch (err) {
            console.error('Failed to load tournaments from server:', err);
        }

        if (!this.tournament) {
            await this.createServerTournament(['Player 1', 'Player 2', 'Player 3', 'Player 4']);
        } else {
            this.renderTournament();
        }
    }

    async createServerTournament(players) {
        try {
            const res = await apiFetch('/api/tournaments/', {
                method: 'POST',
                body: JSON.stringify({ name: 'CloudPong Cup', players }),
            });
            if (res.ok) {
                this.tournament = await res.json();
                this.renderTournament();
            }
        } catch (err) {
            console.error('Error creating tournament:', err);
        }
    }

    renderTournament() {
        if (!this.tournament) return;
        const players = this.tournament.players || ['Player 1', 'Player 2', 'Player 3', 'Player 4'];
        const matches = {};
        (this.tournament.matches || []).forEach((m) => {
            matches[m.round_name] = m;
        });

        this.shadow.getElementById('player1').textContent = players[0];
        this.shadow.getElementById('player2').textContent = players[1];
        this.shadow.getElementById('player3').textContent = players[2];
        this.shadow.getElementById('player4').textContent = players[3];

        const sf1 = matches.semifinal_1;
        const sf2 = matches.semifinal_2;
        const finalM = matches.final;

        const sf1Btn = this.shadow.getElementById('play-semifinal1-btn');
        const sf1Res = this.shadow.getElementById('semifinal1-result');
        if (sf1?.status === 'completed') {
            sf1Btn.disabled = true;
            sf1Btn.textContent = 'Completed';
            sf1Res.textContent = `Winner: ${sf1.winner_name} (${sf1.player1_score}-${sf1.player2_score})`;
        } else {
            sf1Btn.disabled = false;
            sf1Btn.textContent = 'Play Match';
            sf1Res.textContent = '';
        }

        const sf2Btn = this.shadow.getElementById('play-semifinal2-btn');
        const sf2Res = this.shadow.getElementById('semifinal2-result');
        if (sf2?.status === 'completed') {
            sf2Btn.disabled = true;
            sf2Btn.textContent = 'Completed';
            sf2Res.textContent = `Winner: ${sf2.winner_name} (${sf2.player1_score}-${sf2.player2_score})`;
        } else {
            sf2Btn.disabled = false;
            sf2Btn.textContent = 'Play Match';
            sf2Res.textContent = '';
        }

        this.shadow.getElementById('semifinal1-winner').textContent = finalM?.player1_name || 'TBD';
        this.shadow.getElementById('semifinal2-winner').textContent = finalM?.player2_name || 'TBD';

        const finalBtn = this.shadow.getElementById('play-final-btn');
        const finalRes = this.shadow.getElementById('final-result');
        if (finalM?.status === 'completed') {
            finalBtn.disabled = true;
            finalBtn.textContent = 'Completed';
            finalRes.textContent = `Winner: ${finalM.winner_name} (${finalM.player1_score}-${finalM.player2_score})`;
        } else if (sf1?.status === 'completed' && sf2?.status === 'completed') {
            finalBtn.disabled = false;
            finalBtn.textContent = 'Play Final';
            finalRes.textContent = '';
        } else {
            finalBtn.disabled = true;
            finalBtn.textContent = 'Play Final';
            finalRes.textContent = '';
        }

        const champEl = this.shadow.getElementById('tournament-champion');
        champEl.textContent = this.tournament.winner || 'TBD';
    }

    setupEventListeners() {
        this.shadow.getElementById('backButton')?.addEventListener('click', () => {
            appState.currentPage = '/selectgamemode';
        });

        this.shadow.getElementById('play-semifinal1-btn')?.addEventListener('click', () => {
            this.launchServerMatch('semifinal_1');
        });
        this.shadow.getElementById('play-semifinal2-btn')?.addEventListener('click', () => {
            this.launchServerMatch('semifinal_2');
        });
        this.shadow.getElementById('play-final-btn')?.addEventListener('click', () => {
            this.launchServerMatch('final');
        });

        this.shadow.getElementById('apply-players-btn')?.addEventListener('click', async () => {
            const raw = [1, 2, 3, 4].map(
                (i) => (this.shadow.getElementById(`alias${i}`)?.value || '').trim() || `Player ${i}`
            );
            if (new Set(raw).size !== 4) {
                alert('Please enter 4 unique player names.');
                return;
            }
            await this.createServerTournament(raw);
        });
    }

    launchServerMatch(roundName) {
        if (!this.tournament) return;
        appState.currentPage = `/localgame?mode=tournament&tournament_id=${encodeURIComponent(this.tournament.id)}&round=${encodeURIComponent(roundName)}`;
    }
}

customElements.define('tournament-page', TournamentPage);
export default TournamentPage;
