export const mode=(page,name)=>page.locator('.toastui-editor-mode-switch').getByText(name,{exact:true}).click();
export const toolbar=(page,name)=>page.locator(`.toastui-editor-defaultUI-toolbar button.${name}`).click();
export async function heading(page,level){
  await toolbar(page,'heading');
  await page.locator('.toastui-editor-popup-body li').nth(level?level-1:6).click();
}
