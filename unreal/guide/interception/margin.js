const cards = document.querySelector('#margin-cards')
const period = document.querySelector('#margin-period')
const shape = document.querySelector('#margin-shape')

async function read(series) {
  const prefix = series.startsWith('launch-') ? '' : 'timing-'
  const response = await fetch('data/' + prefix + series + '.csv')
  if (!response.ok) throw new Error('Missing contact results')
  // The report contains only numbers and short unquoted identifiers.
  const [header, ...lines] = (await response.text()).trim().split(/\r?\n/)
  const keys = header.split(',')
  return lines.map(line => {
    const values = line.split(',')
    if (values.length !== keys.length || line.includes('"')) throw new Error('Invalid row')
    return Object.fromEntries(keys.map((key, i) => [key, values[i]]))
  })
}

function card(title, row, student = false, launch = false) {
  const hit = row.terminal === 'paint'
  const angle = Number(row.angle_deg)
  const lead = row.arm === 'margin' ? Number(row.first_lead_s) : row.arm === 'surge' ? .25 : 0
  const panel = document.createElement('div')
  panel.className = 'panel'
  const heading = document.createElement('h3')
  heading.textContent = title
  if (row.terminal === 'timeout') {
    const timeout = document.createElement('b')
    timeout.className = 'warm'
    timeout.textContent = 'Timeout · No contact'
    panel.append(heading, timeout)
    return panel
  }
  const score = document.createElement('b')
  score.className = hit ? 'good' : 'warm'
  score.textContent = (hit ? 'Hit' : 'Miss') + ' · ' + angle.toFixed(3) + '°'
  const track = document.createElement('div')
  track.className = 'error-track'
  const marker = document.createElement('i')
  marker.className = score.className
  marker.style.left = Math.min(100, 100 * angle / (launch ? 65 : 50)) + '%'
  track.append(marker)
  const timing = document.createElement('p')
  timing.textContent = Number(row.seconds).toFixed(2) + ' s to contact · ' +
    (student ? row.cross_ticks + ' crossing commands' : lead ? Math.round(lead * 1000) + ' ms earlier' : 'No advance')
  if (launch) {
    const shift = Number(row.shift_m)
    timing.textContent = Number(row.seconds).toFixed(2) + ' s to contact · ' +
      (shift ? (shift * 100).toFixed(1) + ' cm shift' : 'No shift')
  }
  panel.append(heading, score, track, timing)
  return panel
}

try {
  const rows = (await Promise.all(['margin-development', 'margin-fresh'].map(read))).flat()
  const variants = [['stage', 'Original timing'], ['surge', 'Fixed advance'], ['margin', 'Based on uncertainty']]
  function update() {
    const selected = rows.filter(r => r.shape === shape.value && r.period === period.value)
    if (selected.length !== 3 || new Set(selected.map(r => r.seed)).size !== 1 ||
        !variants.every(([arm]) => selected.some(r => r.arm === arm))) {
      cards.textContent = 'No matched comparison for this start.'
      return
    }
    cards.replaceChildren(...variants.map(([arm, title]) => card(title, selected.find(r => r.arm === arm))))
  }
  period.addEventListener('change', update)
  shape.addEventListener('change', update)
  update()
} catch {
  cards.textContent = 'Could not load the results. The recordings are listed in the two CSV files below.'
}

const pair = document.querySelector('#student-cards')
const turn = document.querySelector('#student-period')
const solid = document.querySelector('#student-shape')
try {
  const rows = (await Promise.all(['student-live', 'student-fresh'].map(read))).flat()
  function compare() {
    const selected = rows.filter(r => r.shape === solid.value && r.period === turn.value)
    const original = selected.find(r => ['rim', 'reacquire'].includes(r.arm))
    const student = selected.find(r => r.arm === 'student_speed')
    if (selected.length !== 2 || !original || !student || original.seed !== student.seed) {
      pair.textContent = 'No matched comparison for this start.'
      return
    }
    pair.replaceChildren(card('Original controller', original, true), card('Trained speed model', student, true))
  }
  turn.addEventListener('change', compare)
  solid.addEventListener('change', compare)
  compare()
} catch {
  pair.textContent = 'Could not load the results. See the CSV files below.'
}

const launch = document.querySelector('#launch-cards')
const seconds = document.querySelector('#launch-period')
const target = document.querySelector('#launch-shape')
try {
  const [learning, fast, slow] = await Promise.all(['launch-calibrated', 'launch-follow', 'launch-follow-slow'].map(read))
  const approaches = [...learning, ...fast.concat(slow).filter(row => row.arm === 'follow')]
  const labels = [['reacquire', 'Original approach'], ['calibrated', 'Learned correction'], ['follow', 'Wider correction']]
  function showLaunch() {
    const match = approaches.filter(r => r.period === seconds.value && r.shape === target.value)
    if (match.length !== 3 || new Set(match.map(r => r.seed)).size !== 1 ||
        !labels.every(([arm]) => match.some(r => r.arm === arm))) {
      launch.textContent = 'No matched comparison for this start.'
      return
    }
    launch.replaceChildren(...labels.map(([arm,title]) => card(title, match.find(r => r.arm === arm), false, true)))
  }
  seconds.addEventListener('change', showLaunch)
  target.addEventListener('change', showLaunch)
  showLaunch()
} catch {
  launch.textContent = 'Could not load the approaches. See the CSV files below.'
}
