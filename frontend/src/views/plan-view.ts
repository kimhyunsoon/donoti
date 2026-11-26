import { LitElement, html, css, nothing, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { tokens, ui } from '../style.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { toast } from '../ui.js';

interface Place {
  name: string;
  addr?: string;
  tel?: string;
}

interface Item {
  time: string;
  title: string;
  lines?: string[];
  place?: Place;
  // 이동 구간은 카드 없이 한 줄로 보여 준다
  move?: boolean;
  recipe?: boolean;
  highlight?: boolean;
}

interface Day {
  date: string; // YYYY-MM-DD, 오늘 표시용
  label: string;
  title: string;
  items: Item[];
}

const DAYS: Day[] = [
  {
    date: '2026-12-02',
    label: '12/2 수',
    title: '전날 밤',
    items: [
      { time: '밤', title: '부채살 해동', lines: ['200~250g을 국거리 크기로 잘라 냉장실로 옮기기'] },
      { time: '밤', title: '선물 확인', lines: ['르라보 어나더13 100ml 포장해 두기'] },
    ],
  },
  {
    date: '2026-12-03',
    label: '12/3 목',
    title: '생일 당일, 집',
    items: [
      {
        time: '퇴근 후',
        title: '미역 불리기',
        lines: ['마른 자른미역 약 30g을 찬물에 15분', '미역국 20g, 리조또 8~10g으로 나눠 쓰기'],
      },
      {
        time: '퇴근 후',
        title: '소고기 미역국 끓여 두기',
        lines: ['3~4인분, 내일 아침에 먹을 것'],
      },
      { time: '저녁', title: '미역새우리조또', lines: ['2.2인분, 쌀 1.2컵(180g)'], recipe: true },
      { time: '식후', title: '향수 선물', lines: ['르라보 어나더13'], highlight: true },
    ],
  },
  {
    date: '2026-12-04',
    label: '12/4 금',
    title: '평택 드라이브와 노을',
    items: [
      { time: '아침', title: '미역국 먹기', lines: ['겉옷 챙기기 (전망대가 추움)'] },
      { time: '11:20', title: '집 출발, 카페 기디로', lines: ['차로 약 53분, 45km'], move: true },
      {
        time: '12:13',
        title: '카페 기디',
        lines: ['파이는 12:00부터 판매, 15분 정도 들름', '12/4에 펌킨파이 있는지 미리 전화로 확인'],
        place: { name: '카페 기디', addr: '경기 평택시 특구로5번길 69', tel: '0507-1380-9485' },
      },
      { time: '12:30', title: '스모크타운으로', lines: ['차로 약 25분, 18km'], move: true },
      {
        time: '13:00',
        title: '스모크타운 점심',
        lines: ['13:00 예약 (네이버 예약)', '14:30까지 식사 가능, 14:20쯤 일어나기', '생일 달 샐러드 S 무료 후기가 있으니 신분증 챙기기'],
        place: { name: '스모크타운 평택본점', addr: '경기 평택시 팽성읍 신흥북로49번길 28-3', tel: '0507-1491-9312' },
        highlight: true,
      },
      { time: '14:20', title: '로데오거리까지 걸어서', lines: ['약 10분, 차는 스모크타운에 둠'], move: true },
      {
        time: '14:30',
        title: '안정리 로데오거리 산책',
        lines: ['15:45에 차로 출발할 수 있게 15:35쯤 돌아오기'],
      },
      { time: '15:45', title: '평택항마린센터로', lines: ['차로 약 33분, 23km'], move: true },
      {
        time: '16:20',
        title: '마린센터 14층 전망대',
        lines: ['일몰 17:16, 하늘빛은 17:45까지', '1층 카페 쪽 엘리베이터로 14층, 입장과 주차 무료'],
        place: { name: '평택항마린센터', addr: '경기 평택시 포승읍 평택항만길 73', tel: '031-686-0600' },
        highlight: true,
      },
      { time: '17:40', title: '메인스트리트로', lines: ['차로 약 4분'], move: true },
      {
        time: '17:45',
        title: '메인스트리트',
        lines: ['빵과 음료로 저녁, 퇴근길 정체가 풀리길 기다림', '라스트오더 20:30'],
        place: { name: '메인스트리트', addr: '경기 평택시 포승읍 포승산단로13번길 37-21', tel: '031-684-2223' },
      },
      { time: '18:45', title: '집으로 출발', lines: ['차로 약 1시간 35분, 정체가 풀리는 중'], move: true },
      { time: '20:20', title: '귀가' },
    ],
  },
];

const RECIPE_STEPS = [
  '육수: 물에 치킨스톡, 다시마, 월계수잎. 다시마는 끓기 직전, 월계수잎은 10분쯤 뒤 건짐',
  '퓨레: 불린 미역 7~8g을 10~20초 데쳐 찬물에 식히고, 육수로 농도 맞춰 블렌더로 감',
  '새우 오일: 올리브오일에 새우 꼬리, 미역 조금(1g), 로즈마리 작은 가지 하나를 약불로. 로즈마리는 향 나면 빼고, 미역은 바삭해지면 건져 둠',
  '양파, 셀러리, 마늘 다져 볶고, 씻지 않은 쌀을 가장자리가 반투명해질 때까지 2~3분 볶음',
  '화이트와인 붓고 날린 뒤 육수를 나눠 부으며 13~15분. 가끔만 젓고, 심이 살짝 남은 되직한 상태에서 불 끔',
  '새우를 한입 크기로 잘라 새우 오일에 살짝만 익힘',
  '찬 버터로 만테카레, 퓨레는 2/3 먼저 넣고 맛 보며 추가. 소금, 후추, 레몬즙으로 간',
  '담고 새우 올린 뒤 오일 두르고 바삭한 미역 부숴 올림',
];

function todayKst(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

// https 가 아니거나 권한이 막힌 브라우저에서도 복사되도록 textarea 방식으로 한 번 더 시도한다
async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast(`복사했어요: ${text}`, 2000);
}

@customElement('plan-view')
export class PlanView extends LitElement {
  static styles = [
    tokens,
    ui,
    css`
      :host {
        display: block;
        max-width: 480px;
        margin: 0 auto;
        min-height: 100dvh;
        padding-bottom: calc(32px + env(safe-area-inset-bottom));
      }
      .tabs {
        position: sticky;
        top: calc(58px + env(safe-area-inset-top));
        z-index: 4;
        background: var(--bg);
        padding: 0 16px 8px;
      }
      .day { margin: 8px 16px 20px; scroll-margin-top: calc(110px + env(safe-area-inset-top)); }
      .day-head { display: flex; align-items: baseline; gap: 8px; margin: 6px 4px 10px; }
      .day-head h2 { font-size: 1.1rem; margin: 0; }
      .today {
        font-size: 0.75rem;
        font-weight: 700;
        color: var(--accent);
        background: var(--accent-soft);
        border-radius: 999px;
        padding: 2px 8px;
      }
      .item { display: grid; grid-template-columns: 54px 1fr; gap: 10px; margin-bottom: 8px; }
      .time { font-weight: 700; font-size: 0.92rem; padding-top: 16px; text-align: right; font-variant-numeric: tabular-nums; }
      .item.move .time { padding-top: 8px; color: var(--text-sub); font-weight: 600; }
      .card { padding: 14px 16px; }
      .card.hl { box-shadow: inset 3px 0 0 var(--accent); }
      .card h3 { margin: 0 0 4px; font-size: 1rem; }
      .lines { margin: 0; padding: 0; list-style: none; color: var(--text-sub); font-size: 0.88rem; line-height: 1.5; }
      .move-row { padding: 8px 4px; font-size: 0.9rem; }
      .move-row b { font-weight: 600; }
      .move-row .lines { display: inline; }
      .place { margin-top: 10px; display: flex; flex-direction: column; gap: 6px; }
      .copy {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        text-align: left;
        background: var(--surface-weak);
        color: var(--text);
        border-radius: 12px;
        padding: 10px 12px;
        font-size: 0.9rem;
        font-weight: 600;
        user-select: text;
      }
      .copy:active { background: var(--border); }
      .copy .k { color: var(--text-sub); font-size: 0.78rem; font-weight: 600; flex-shrink: 0; width: 28px; }
      .copy .v { flex: 1; min-width: 0; overflow-wrap: anywhere; }
      .copy .ic { color: var(--text-sub); flex-shrink: 0; }
      .tel { display: inline-flex; align-items: center; gap: 6px; color: var(--accent); font-size: 0.88rem; font-weight: 600; padding: 4px 2px; }
      details { margin-top: 10px; }
      summary { cursor: pointer; color: var(--accent); font-weight: 700; font-size: 0.9rem; padding: 4px 0; }
      .recipe { margin: 8px 0 0; padding-left: 20px; font-size: 0.88rem; line-height: 1.55; }
      .recipe li { margin-bottom: 6px; }
    `,
  ];

  connectedCallback(): void {
    super.connectedCallback();
    // 로그인하지 않았으면 api 가 로그인 화면으로 보낸다
    void api('/api/auth/me');
  }

  firstUpdated(): void {
    const today = todayKst();
    if (DAYS.some((d) => d.date === today)) this.jump(today, false);
  }

  private jump(date: string, smooth = true): void {
    this.renderRoot.querySelector(`#d${date}`)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  }

  private renderPlace(p: Place): TemplateResult {
    return html`
      <div class="place">
        <button class="copy" @click=${(): void => void copyText(p.name)}>
          <span class="k">상호</span><span class="v">${p.name}</span><span class="ic">${icon('copy', 16)}</span>
        </button>
        ${p.addr
          ? html`<button class="copy" @click=${(): void => void copyText(p.addr!)}>
              <span class="k">주소</span><span class="v">${p.addr}</span><span class="ic">${icon('copy', 16)}</span>
            </button>`
          : nothing}
        ${p.tel ? html`<a class="tel" href="tel:${p.tel.replace(/-/g, '')}">${icon('phone', 15)} ${p.tel}</a>` : nothing}
      </div>
    `;
  }

  private renderItem(it: Item): TemplateResult {
    const lines = it.lines?.length
      ? html`<ul class="lines">${it.lines.map((l) => html`<li>${l}</li>`)}</ul>`
      : nothing;
    if (it.move) {
      return html`
        <div class="item move">
          <span class="time">${it.time}</span>
          <div class="move-row">
            <b>${it.title}</b>
            ${lines}
            ${it.place ? this.renderPlace(it.place) : nothing}
          </div>
        </div>
      `;
    }
    return html`
      <div class="item">
        <span class="time">${it.time}</span>
        <div class="card ${it.highlight ? 'hl' : ''}">
          <h3>${it.title}</h3>
          ${lines}
          ${it.place ? this.renderPlace(it.place) : nothing}
          ${it.recipe
            ? html`<details>
                <summary>레시피 보기</summary>
                <ol class="recipe">${RECIPE_STEPS.map((s) => html`<li>${s}</li>`)}</ol>
              </details>`
            : nothing}
        </div>
      </div>
    `;
  }

  render(): TemplateResult {
    const today = todayKst();
    return html`
      <div class="top">
        <button class="btn-icon" aria-label="뒤로" @click=${(): void => { location.hash = '#/settings'; }}>
          ${icon('chevron-left', 22)}
        </button>
        <h1>생일 일정</h1>
      </div>
      <div class="tabs">
        <div class="segmented">
          ${DAYS.map(
            (d) => html`<button class=${d.date === today ? 'on' : ''} @click=${(): void => this.jump(d.date)}>${d.label}</button>`,
          )}
        </div>
      </div>
      ${DAYS.map(
        (d) => html`
          <section class="day" id="d${d.date}">
            <div class="day-head">
              <h2>${d.label}</h2>
              <span class="sub">${d.title}</span>
              ${d.date === today ? html`<span class="today">오늘</span>` : nothing}
            </div>
            ${d.items.map((it) => this.renderItem(it))}
          </section>
        `,
      )}
    `;
  }
}
