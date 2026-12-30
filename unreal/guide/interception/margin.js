const cards = document.querySelector('#margin-cards')
const period = document.querySelector('#margin-period')
const shape = document.querySelector('#margin-shape')

async function read(series) {
  const response = await fetch('data/timing-margin-' + series + '.csv')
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

function card(title, row) {
  const hit = row.terminal === 'paint'
  const angle = Number(row.angle_deg)
  const lead = row.arm === 'margin' ? Number(row.first_lead_s) : row.arm === 'surge' ? .25 : 0
  const panel = document.createElement('div')
  panel.className = 'panel'
  const heading = document.createElement('h3')
  heading.textContent = title
  const score = document.createElement('b')
  score.className = hit ? 'good' : 'warm'
  score.textContent = (hit ? 'Hit' : 'Miss') + ' · ' + angle.toFixed(3) + '°'
  const track = document.createElement('div')
  track.className = 'error-track'
  const marker = document.createElement('i')
  marker.className = score.className
  marker.style.left = Math.min(100, 2 * angle) + '%'
  track.append(marker)
  const timing = document.createElement('p')
  timing.textContent = Number(row.seconds).toFixed(2) + ' s to contact · ' +
    (lead ? Math.round(lead * 1000) + ' ms earlier' : 'No advance')
  panel.append(heading, score, track, timing)
  return panel
}

try {
  const rows = (await Promise.all(['development', 'fresh'].map(read))).flat()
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
