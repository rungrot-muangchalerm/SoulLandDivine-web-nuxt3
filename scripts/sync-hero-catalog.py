"""Refresh playable heroes and their mail rewards from the sibling game repos."""
import json
import re
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path

web = Path(__file__).resolve().parents[1]
client = web.parent / 'SoulLandDivine-client/Assets'
server = web.parent / 'SoulLandDivine-server/Data/XML'
thai = client / 'Resources/XML/l10n_TH_gen/Client'


def rows(path):
    return {row['id']: row for row in (node.attrib for node in ET.parse(path).getroot())}


def load(name):
    return json.loads((web / 'data' / name).read_text(encoding='utf-8-sig'))


def sprite(atlas, icon, folder, prefix=''):
    source = next((client / 'UIAtlasSprites' / atlas).rglob(icon + '.png'), None)
    if not source:
        return None
    url = f'/{folder}/{prefix}{source.name}'
    target = web / 'public' / url[1:]
    if not target.exists() or target.read_bytes() != source.read_bytes():
        shutil.copyfile(source, target)
    return url


def main():
    config = rows(server / 'Hero/HeroCard.xml')
    fragments = rows(server / 'Bag/HeroFragment.xml')
    names = rows(thai / 'Hero/HeroCardClient.xml')
    labels = rows(thai / 'Text/Bag/HeroFragment_Text.xml')
    catalog = load('code-card-catalog.json')
    cards = {card['id']: card for card in catalog['heroes']}
    rings = {ring['id'] for ring in catalog['rings']}
    placeholders = {i for i, row in rows(server / 'SoulRing/SoulRing.xml').items()
                    if row['Icon'] == 'item_lingshi'}
    rewards = [r for r in load('email-reward-catalog.json') if r['rewardType'] not in ('7', '9')]
    playable = {i for i, hero in config.items() if hero.get('HeroFragment') in fragments}
    fallback = []
    for i in sorted(playable, key=int):
        hero, label = config[i], names[i]
        if fragments[hero['HeroFragment']]['HeroId'] != i:
            raise ValueError(f'Fragment mismatch for {i}')
        icon = sprite(label['Atlas'], label['Icon'], 'code-cards/heroes')
        if not icon or not re.search('[ก-๙]', label['HeroName']):
            raise ValueError(f'Missing portrait or Thai name for {i}')
        reward = dict(id=i, rewardType='7', name=label['HeroName'], iconUrl=icon)
        rewards.append(reward)
        card = cards.setdefault(i, dict(portraitUrl=icon, portraitKind='icon'))
        ids = list(dict.fromkeys(r for r in label['RecommondSoulRing'].split('|')
                                 if r and r not in placeholders))
        if not ids or not rings.issuperset(ids):
            raise ValueError(f'Invalid ring recommendations for {i}')
        card.update(reward, job=int(hero['Job']), quality=int(hero['Quality']), recommendedRingIds=ids)
        if card['portraitKind'] == 'icon':
            card['portraitUrl'] = icon

    for i, item in sorted(fragments.items(), key=lambda pair: int(pair[0])):
        hero = item['HeroId']
        if hero not in playable:
            raise ValueError(f'Unknown hero for {i}')
        name = labels[i]['ItemName']
        if not re.search('[ก-๙]', name):
            prefix = 'ตราวิญญาณเทพ' if item.get('IsGod') == '1' else 'เศษวิญญาจารย์'
            name = prefix + ' · ' + names[hero]['HeroName']
        icon = cards[hero]['iconUrl']
        if item['Icon'] != names[hero]['Icon']:
            special = sprite(item['IconAtlas'], item['Icon'], 'icons_hero_fragments', i + '_')
            if not special:
                fallback.append(i)
            icon = special or icon
        rewards.append(dict(id=i, rewardType='9', name=name, iconUrl=icon))

    catalog['heroes'] = sorted(cards.values(), key=lambda card: int(card['id']))
    for filename, data, indent in [('email-reward-catalog.json', rewards, 4),
                                   ('code-card-catalog.json', catalog, 2)]:
        text = json.dumps(data, ensure_ascii=False, indent=indent,
                          separators=(',', ':  ' if indent == 4 else ': '))
        (web / 'data' / filename).write_text(text + '\n', encoding='utf-8')
    print(f'{len(playable)} heroes, {len(fragments)} fragments, portrait fallbacks: {fallback}')


if __name__ == '__main__':
    main()
