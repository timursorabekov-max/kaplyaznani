const questions = {
  women: [
    'Насколько сейчас моё тело ощущается тяжёлым?',
    'Насколько свободно сейчас движется моя шея и плечи?',
    'Насколько я чувствую тепло или холод в кистях рук? (10 = тепло)',
    'Насколько легко сейчас мой живот поднимается и опускается при дыхании?',
    'Насколько я ощущаю напряжение в челюсти или вокруг рта?',
    'Насколько сейчас мои стопы чувствуют опору?',
    'Насколько тело кажется мне «чужим» или далёким?',
    'Насколько легко сейчас сделать полный выдох?',
    'Насколько я чувствую пульсацию или вибрацию где-то в теле?',
    'Насколько сейчас хочется свернуться или сжаться?',
    'Насколько тело готово к мягкому движению прямо сейчас?',
    'Насколько сейчас мысли текут медленно и вязко?',
    'Насколько легко удержать внимание на одном ощущении дольше 10 секунд?',
    'Насколько голова ощущается «заполненной»?',
    'Насколько быстро я замечаю, что ушла в воспоминания или планы?',
    'Насколько сейчас легко отпустить мысль, которая только что возникла?',
    'Насколько ясен «фон» сознания (есть ли ощущение пространства внутри головы)?',
    'Насколько сейчас хочется что-то анализировать или объяснять?',
    'Насколько я чувствую себя наблюдателем своих мыслей, а не их пленницей?',
    'Насколько легко сейчас переключиться с одной темы на другую?',
    'Насколько ум кажется «шумным»?',
    'Насколько я сейчас способна просто смотреть на что-то без оценки?',
    'Насколько сейчас внутри есть ощущение мягкой радости без причины?',
    'Насколько легко сейчас искренне улыбнуться?',
    'Насколько я чувствую себя «на своём месте» в этой минуте?',
    'Насколько сейчас ощущается связь с кем-то (даже если человека нет рядом)?',
    'Насколько легко принимать себя такой, какая я есть прямо сейчас?',
    'Насколько внутри есть ощущение, что меня видят и принимают?',
    'Насколько сейчас хочется закрыться от мира?',
    'Насколько я чувствую внутреннюю свободу делать то, что хочу?',
    'Насколько сильно сейчас желание просто быть, а не «достигать»?',
    'Насколько жизнь ощущается живой и интересной в этот момент?',
    'Насколько я чувствую себя частью чего-то большего, чем я сама?',
    'Насколько сейчас внутри есть тихая благодарность (даже если не к кому-то конкретному)?'
  ],
  men: [
    'Насколько сейчас тело ощущается собранным и плотным?',
    'Насколько свободно движется грудная клетка при дыхании?',
    'Насколько я чувствую тепло или холод в руках и предплечьях? (10 = тепло)',
    'Насколько легко сейчас расслабить живот?',
    'Насколько ощущается зажим в нижней челюсти или шее?',
    'Насколько стопы уверенно стоят на земле?',
    'Насколько тело кажется «не моим» или отстранённым?',
    'Насколько легко сделать глубокий спокойный вдох?',
    'Насколько я чувствую внутреннюю опору в теле?',
    'Насколько сейчас хочется напрячься или сжаться?',
    'Насколько тело готово к действию или движению прямо сейчас?',
    'Насколько сейчас мысли идут тяжело и медленно?',
    'Насколько легко удерживать внимание на одном ощущении?',
    'Насколько голова ощущается перегруженной?',
    'Насколько быстро я ловлю себя на том, что ушёл в будущее или прошлое?',
    'Насколько легко отпустить мысль, которая крутится?',
    'Насколько внутри головы есть ощущение пространства и ясности?',
    'Насколько сейчас сильное желание всё контролировать или просчитывать?',
    'Насколько я чувствую себя хозяином своих мыслей?',
    'Насколько легко переключать внимание?',
    'Насколько ум сейчас «гудит» или шумит?',
    'Насколько я способен просто наблюдать ситуацию без желания её исправить?',
    'Насколько сейчас внутри есть спокойная сила или уверенность без причины?',
    'Насколько легко сейчас искренне рассмеяться?',
    'Насколько я чувствую, что нахожусь «на своём месте»?',
    'Насколько ощущается связь с другими людьми (даже на расстоянии)?',
    'Насколько легко принимать себя таким, какой я есть в этот момент?',
    'Насколько внутри есть ощущение, что меня уважают и принимают?',
    'Насколько сейчас хочется отгородиться или уйти в себя?',
    'Насколько я чувствую внутреннюю свободу?',
    'Насколько сильно желание действовать из интереса, а не из долженствования?',
    'Насколько жизнь ощущается живой и полной прямо сейчас?',
    'Насколько я чувствую себя частью чего-то большего?',
    'Насколько сейчас внутри есть тихое уважение к жизни (или благодарность)?'
  ]
};

const visitorStorageKey = 'kaplya-visitor-id';
const identityPanel = document.getElementById('identity-panel');
const identityForm = document.getElementById('identity-form');
const testPanel = document.getElementById('test-panel');
const resultPanel = document.getElementById('result-panel');
const questionTitle = document.getElementById('question-title');
const questionBlock = document.getElementById('question-block');
const questionCounter = document.getElementById('question-counter');
const questionOptions = document.getElementById('question-options');
const answerError = document.getElementById('answer-error');
const progress = document.getElementById('test-progress');
const previousButton = document.getElementById('previous-question');
const nextButton = document.getElementById('next-question');
const saveStatus = document.getElementById('save-status');
const retrySaveButton = document.getElementById('retry-save');

const state = {
  name: '',
  gender: '',
  answers: Array(34).fill(null),
  currentQuestion: 0,
  testId: '',
  visitorId: ''
};

function getVisitorId() {
  try {
    let visitorId = localStorage.getItem(visitorStorageKey);
    if (!visitorId) {
      visitorId = crypto.randomUUID();
      localStorage.setItem(visitorStorageKey, visitorId);
    }
    return visitorId;
  } catch (error) {
    console.error('Не удалось сохранить идентификатор посетителя:', error);
    return crypto.randomUUID();
  }
}

function renderQuestion() {
  const list = questions[state.gender];
  const index = state.currentQuestion;
  questionTitle.textContent = list[index];
  questionBlock.textContent = `Вопрос ${index + 1} из ${list.length}`;
  questionCounter.textContent = `${index + 1} / ${list.length}`;
  progress.style.width = `${((index + 1) / list.length) * 100}%`;
  previousButton.disabled = index === 0;
  nextButton.textContent = index === list.length - 1 ? 'Узнать результат' : 'Далее →';
  answerError.textContent = '';
  questionOptions.replaceChildren();

  for (let value = 0; value <= 10; value += 1) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'answer-option';
    option.textContent = String(value);
    option.setAttribute('aria-pressed', String(state.answers[index] === value));
    if (state.answers[index] === value) option.classList.add('selected');
    option.addEventListener('click', () => {
      state.answers[index] = value;
      questionOptions.querySelectorAll('.answer-option').forEach((button) => {
        const selected = button === option;
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
      answerError.textContent = '';
    });
    questionOptions.append(option);
  }
}

function getResult() {
  const average = state.answers.reduce((sum, answer) => sum + answer, 0) / state.answers.length;
  const results = [
    { max: 1.5, floor: '-6', zone: 'Красная зона', description: 'Критическое истощение.' },
    { max: 2.5, floor: '-5', zone: 'Красная зона', description: 'Хаос и отчаяние.' },
    { max: 3.5, floor: '-4', zone: 'Красная зона', description: 'Апатия и бессилие.' },
    { max: 4.5, floor: '-3', zone: 'Красная зона', description: 'Паника и страх.' },
    { max: 5.5, floor: '-2', zone: 'Красная зона', description: 'Раздражение и стресс.' },
    { max: 6.3, floor: '-1', zone: 'Красная зона', description: 'Тревога и напряжение.' },
    { max: 7, floor: '0', zone: 'Серая зона', description: 'Порог выбора. Автопилот.' },
    { max: 7.5, floor: '+1', zone: 'Зелёная зона', description: 'Ровное состояние.' },
    { max: 8, floor: '+2', zone: 'Зелёная зона', description: 'Тепло и довольство.' },
    { max: 8.5, floor: '+3', zone: 'Зелёная зона', description: 'Уверенность и радость.' },
    { max: 9, floor: '+4', zone: 'Зелёная зона', description: 'Энтузиазм и азарт.' },
    { max: 9.5, floor: '+5', zone: 'Зелёная зона', description: 'Поток и счастье.' },
    { max: Infinity, floor: '+6', zone: 'Зелёная зона', description: 'Пиковый экстаз.' }
  ];
  const result = results.find((item) => average < item.max);
  const ranges = { low: 0, mid: 0, high: 0, top: 0 };
  state.answers.forEach((value) => {
    if (value <= 2) ranges.low += 1;
    else if (value <= 5) ranges.mid += 1;
    else if (value <= 8) ranges.high += 1;
    else ranges.top += 1;
  });
  return { ...result, average: Number(average.toFixed(2)), ranges };
}

function showResult() {
  state.testId = crypto.randomUUID();
  const result = getResult();
  testPanel.hidden = true;
  resultPanel.hidden = false;
  document.getElementById('result-floor').textContent = `Этаж ${result.floor}`;
  document.getElementById('result-zone').textContent = result.zone;
  document.getElementById('result-description').textContent = result.description;
  document.getElementById('range-low').textContent = result.ranges.low;
  document.getElementById('range-mid').textContent = result.ranges.mid;
  document.getElementById('range-high').textContent = result.ranges.high;
  document.getElementById('range-top').textContent = result.ranges.top;
  saveTestResult();
}

async function saveTestResult() {
  saveStatus.className = 'save-status';
  saveStatus.textContent = 'Сохраняем итоговый результат…';
  retrySaveButton.hidden = true;
  try {
    const response = await fetch('/api/analytics/test-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: state.name,
        gender: state.gender,
        answers: state.answers,
        testId: state.testId,
        visitorId: state.visitorId,
        consent: true
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось сохранить результат.');
    saveStatus.textContent = 'Результат сохранён. Отдельные ответы на вопросы не сохранялись.';
    saveStatus.classList.add('success');
  } catch (error) {
    saveStatus.textContent = error.message || 'Не удалось сохранить результат.';
    saveStatus.classList.add('error');
    retrySaveButton.hidden = false;
  }
}

identityForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!identityForm.reportValidity()) return;
  const formData = new FormData(identityForm);
  state.name = String(formData.get('name')).trim().replace(/\s+/g, ' ');
  state.gender = String(formData.get('gender'));
  state.visitorId = getVisitorId();
  identityPanel.hidden = true;
  testPanel.hidden = false;
  renderQuestion();
});

previousButton.addEventListener('click', () => {
  if (state.currentQuestion > 0) {
    state.currentQuestion -= 1;
    renderQuestion();
  }
});

nextButton.addEventListener('click', () => {
  if (state.answers[state.currentQuestion] === null) {
    answerError.textContent = 'Выберите оценку от 0 до 10, чтобы продолжить.';
    return;
  }
  if (state.currentQuestion === state.answers.length - 1) {
    showResult();
    return;
  }
  state.currentQuestion += 1;
  renderQuestion();
});

retrySaveButton.addEventListener('click', saveTestResult);

document.getElementById('restart-test').addEventListener('click', () => {
  state.answers = Array(34).fill(null);
  state.currentQuestion = 0;
  state.testId = '';
  identityForm.reset();
  testPanel.hidden = true;
  resultPanel.hidden = true;
  identityPanel.hidden = false;
  document.getElementById('participant-name').focus();
});
