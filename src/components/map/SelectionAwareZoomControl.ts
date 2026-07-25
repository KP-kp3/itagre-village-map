import type { IControl, LngLatLike, Map as MaplibreMap } from "maplibre-gl";

// MapLibre標準のNavigationControlはズームボタン押下時、常に画面中央を軸に拡大縮小する。
// 一覧からピンを選択した状態だと、PopupCardに隠れないよう選択ピンを画面中央からやや
// 上にずらして表示している(VillageMap.tsxのSELECT_PAN_OFFSET)ため、標準の挙動のままだと
// ズームのたびに選択中のピンが画面からずれてしまう。DOM構造・クラス名は標準のNavigationControl
// と同じにし、maplibre-gl.cssのスタイルがそのまま適用されるようにしている
export class SelectionAwareZoomControl implements IControl {
  private container: HTMLDivElement | null = null;
  private getAround: () => LngLatLike | undefined;

  constructor(getAround: () => LngLatLike | undefined) {
    this.getAround = getAround;
  }

  onAdd(map: MaplibreMap): HTMLElement {
    const container = document.createElement("div");
    container.className = "maplibregl-ctrl maplibregl-ctrl-group";
    this.container = container;

    container.appendChild(
      this.createButton("拡大", "maplibregl-ctrl-zoom-in", () => {
        map.easeTo({
          zoom: map.getZoom() + 1,
          around: this.getAround() ?? map.getCenter(),
          duration: 300,
        });
      }),
    );
    container.appendChild(
      this.createButton("縮小", "maplibregl-ctrl-zoom-out", () => {
        map.easeTo({
          zoom: map.getZoom() - 1,
          around: this.getAround() ?? map.getCenter(),
          duration: 300,
        });
      }),
    );

    return container;
  }

  onRemove(): void {
    this.container?.parentNode?.removeChild(this.container);
    this.container = null;
  }

  private createButton(
    label: string,
    className: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.setAttribute("aria-label", label);
    button.setAttribute("title", label);
    const icon = document.createElement("span");
    icon.className = "maplibregl-ctrl-icon";
    icon.setAttribute("aria-hidden", "true");
    button.appendChild(icon);
    button.addEventListener("click", onClick);
    return button;
  }
}
