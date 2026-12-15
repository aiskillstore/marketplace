function checkpointRow({revision, text, timestamp, expandable = false, label}) {
  const row = document.createElement('li')
  const stamp = document.createElement('small')
  stamp.textContent = ['Revision: ' + revision, timestamp, label].filter(Boolean).join(' · ')
  let heading = row
  if (expandable) {
    const details = document.createElement('details')
    heading = document.createElement('summary')
    details.append(heading)
    row.append(details)
  }
  heading.append(text, stamp)
  return row
}
