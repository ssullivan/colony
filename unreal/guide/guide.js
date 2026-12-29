const group = document.querySelector('.controls')
const buttons = Array.from(group.querySelectorAll('button'))
function show(selected) {
  for (const button of buttons) {
    const active = button === selected
    button.setAttribute('aria-pressed', String(active))
    document.getElementById(button.getAttribute('aria-controls')).hidden = !active
  }
}
for (const button of buttons) button.addEventListener('click', () => show(button))
show(buttons[0])
group.hidden = false
