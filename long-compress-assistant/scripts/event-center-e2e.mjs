import { By, until } from 'selenium-webdriver'

const eventElement = id => By.css(`[data-testid="${id}"]`)
const locate = (driver, id, timeout = 10_000) => driver.wait(until.elementLocated(eventElement(id)), timeout)

async function openEventCenter(driver, timeout) {
  await (await locate(driver, 'event-center-open', timeout)).click()
  return locate(driver, 'event-center-list', timeout)
}

export async function closeEventCenter(driver, timeout = 5_000) {
  const popover = await locate(driver, 'event-center-popover', timeout)
  await (await locate(driver, 'event-center-open', timeout)).click()
  await driver.wait(until.stalenessOf(popover), timeout)
}

export async function openRecoveryEvent(driver, id, optional = false) {
  const list = await openEventCenter(driver)
  await (await locate(driver, 'event-center-pending-tab')).click()
  const entry = optional ? (await list.findElements(eventElement(id)))[0] : await locate(driver, id)
  if (!entry) {
    await closeEventCenter(driver)
    return false
  }
  await entry.click()
  await driver.wait(until.stalenessOf(list), 5_000)
  return true
}

export async function restorePendingDrafts(driver, optional = false) {
  if (!await openRecoveryEvent(driver, 'pending-draft-recovery-open', optional)) return false
  const dialog = await locate(driver, 'pending-draft-recovery')
  await (await locate(driver, 'pending-draft-restore')).click()
  await driver.wait(until.stalenessOf(dialog), 15_000)
  return true
}

export async function discardPendingDrafts(driver) {
  if (!await openRecoveryEvent(driver, 'pending-draft-recovery-open', true)) return
  const dialog = await locate(driver, 'pending-draft-recovery')
  await (await locate(driver, 'pending-draft-discard')).click()
  await (await locate(driver, 'pending-draft-discard-confirm')).click()
  await driver.wait(until.stalenessOf(dialog), 5_000)
}

export async function openEventMessage(driver, pattern, timeout = 5_000) {
  await openEventCenter(driver, timeout)
  await (await locate(driver, 'event-center-messages-tab', timeout)).click()
  const message = await driver.wait(async () => {
    for (const row of await driver.findElements(eventElement('event-center-message'))) {
      if (pattern.test(await row.getAttribute('textContent'))) return row
    }
    return false
  }, timeout)
  await message.click()
  return locate(driver, 'event-center-detail', timeout)
}

export async function readEventMessage(driver, pattern, timeout = 5_000) {
  const text = await (await openEventMessage(driver, pattern, timeout)).getText()
  await closeEventCenter(driver, timeout)
  return text
}
