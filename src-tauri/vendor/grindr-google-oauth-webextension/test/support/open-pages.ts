type Closable = { close: () => Promise<void> };

const openPages: Closable[] = [];

export const track = <Page extends Closable>(page: Page) => {
	openPages.push(page);
	return page;
};

export const closeOpenPages = async () => {
	for (const page of openPages.splice(0).reverse()) await page.close();
};
