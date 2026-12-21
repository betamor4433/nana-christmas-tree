(function applyNanaGiftPersonalization() {
  var versionKey = 'nana-private-gift-version';
  if (localStorage.getItem(versionKey) !== '1') {
    localStorage.setItem('aurora-noel:name', JSON.stringify('娜娜宝宝'));
    localStorage.setItem(
      'aurora-noel:message',
      JSON.stringify(
        '圣诞快乐！愿今夜的星光都偏爱你，每个心愿都有回应。往后的每个冬天，我都想陪你一起看雪、一起许愿。',
      ),
    );
    localStorage.setItem(versionKey, '1');
  }
})();
