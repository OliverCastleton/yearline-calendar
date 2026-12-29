/* A sample year, built for whichever year is on screen. */
window.exampleCalendar = function (y) {
  const d = (monthDay) => `${y}-${monthDay}`;
  const ev = (title, start, end, category, icon) => ({ title, start: d(start), end: d(end || start), category, icon: icon || '' });
  const goal = (title, month, category) => ({ title, month: d(month), category });
  return {
    title: 'Example year',
    categories: [
      { id: 'school', name: 'School', color: '#3b5bdb' },
      { id: 'training', name: 'Training', color: '#2b8a3e' },
      { id: 'life', name: 'Life', color: '#e8590c' }
    ],
    events: [
      ev('Exam session', '01-18', '01-29', 'school', '📚'),
      ev('Base training block', '02-01', '03-21', 'training'),
      ev('Science fair', '03-12', '', 'school', '🔬'),
      ev('Easter break', '03-25', '04-03', 'life'),
      ev('Swim technique camp', '04-17', '04-18', 'training', '🏊'),
      ev('First open-water swim', '05-09', '', 'training', '🌊'),
      ev('Final exams', '06-16', '07-02', 'school'),
      ev('Interrail trip', '07-19', '08-04', 'life', '🚆'),
      ev('Race week', '09-13', '09-19', 'training', '🏁'),
      ev('Semester starts', '10-04', '', 'school'),
      ev('Side project sprint', '11-01', '11-28', 'life'),
      ev('Winter break', '12-23', '12-31', 'life', '❄️')
    ],
    sometime: [
      goal('Get a bike fit', '02', 'training'),
      goal('Visit two universities', '04', 'school'),
      goal('Learn to cook five dinners', '08', 'life'),
      goal('Plan next season', '10', 'training')
    ],
    yearNotes: { [y]: 'Theme: show up, then improve.' }
  };
};
