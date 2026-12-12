// 몰 A·B 의 반품 API 를 부른다. 몰 C 는 API 가 없어 CS 담당이 엑셀을 올린다(intake/upload.js)
const BASE = { A: process.env.MALL_A_API, B: process.env.MALL_B_API };
export async function fetchReturns(mall, since) {
  const res = await fetch(`${BASE[mall]}/returns?since=${since}`);
  return res.json();
}
