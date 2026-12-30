/**
 * Sichere DOM- und SVG-Helfer ohne innerHTML (Mozilla AMO addons-linter konform).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

export function el(tag, props = null, ...children) {
    const node = document.createElement(tag);
    if (props) {
        Object.entries(props).forEach(([key, value]) => {
            if (value === undefined || value === null || value === false) return;
            if (key === 'className') {
                node.className = String(value);
            } else if (key === 'text') {
                node.textContent = String(value);
            } else if (key === 'style' && typeof value === 'object') {
                Object.assign(node.style, value);
            } else if (key === 'dataset' && typeof value === 'object') {
                Object.entries(value).forEach(([dk, dv]) => {
                    if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
                });
            } else if (key === 'attrs' && typeof value === 'object') {
                Object.entries(value).forEach(([ak, av]) => {
                    if (av !== undefined && av !== null) node.setAttribute(ak, String(av));
                });
            } else if (key in node && key !== 'list' && key !== 'type') {
                node[key] = value;
            } else {
                node.setAttribute(key, String(value));
            }
        });
    }
    children.flat().forEach((child) => {
        if (child === undefined || child === null || child === false) return;
        if (typeof child === 'string' || typeof child === 'number') {
            node.appendChild(document.createTextNode(String(child)));
        } else {
            node.appendChild(child);
        }
    });
    return node;
}

export function svgIcon(pathD, size = 16, extraAttrs = null) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    if (extraAttrs) {
        Object.entries(extraAttrs).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
                svg.setAttribute(key, String(value));
            }
        });
    }
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', pathD);
    svg.appendChild(path);
    return svg;
}

export function setSvgPath(svgEl, pathD) {
    if (!svgEl) return;
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', pathD);
    svgEl.replaceChildren(path);
}
