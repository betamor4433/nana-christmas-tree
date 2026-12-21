(() => {
  const form = document.querySelector('.gate-form');
  const monthInput = document.querySelector('#birthday-month');
  const dayInput = document.querySelector('#birthday-day');
  const error = document.querySelector('.gate-error');

  function show(message) {
    error.textContent = message;
    error.classList.add('is-visible');
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const month = monthInput.value.trim();
    const day = dayInput.value.trim();
    if (!month || !day) {
      show('先把生日的月份和日期都告诉我呀。');
      (month ? dayInput : monthInput).focus();
      return;
    }
    const numericMonth = Number(month);
    const numericDay = Number(day);
    if (
      !/^\d{1,2}$/.test(month) ||
      !/^\d{1,2}$/.test(day) ||
      numericMonth < 1 ||
      numericMonth > 12 ||
      numericDay < 1 ||
      numericDay > 31
    ) {
      show('月份和日期要写成数字呀，再检查一下～');
      return;
    }

    if (numericMonth !== 8 || numericDay !== 1) {
      show('这个日子好像还不对呀，再想一想～');
      return;
    }

    sessionStorage.setItem('nana-month-day-unlocked', '1');
    location.href = './tree.html';
  });
})();
