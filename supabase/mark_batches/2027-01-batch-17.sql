-- Corrections found by reading sampled links, rechecking the fifteen newest marks and comparing cards with the same wording.
-- Run as the database owner, then: select * from public.apply_mark_batch('2027-01-batch-17'); Undo: select public.undo_mark_batch('2027-01-batch-17');
begin;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'any-type', 'add', 'cause', 'Gives your creatures every creature type' from unnest(string_to_array('
0a064c10-5bd1-41ec-b2b5-d0eb33c73c9b,
17e905ca-c0bd-473d-95a7-e180ba5fea43,
68865793-daeb-4c55-80cb-12853f9f96c4,
7ad6be4e-5c3c-4633-a641-beb06e4129b9,
a0c956dc-d7de-4f11-b76f-7537fbee1731,
e67a820b-6249-478e-91db-9827e44aa60a', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'artifact-dies', 'add', 'benefit', 'Waits for your artifacts to go to the graveyard' from unnest(string_to_array('
57f0c89c-79ad-4786-9497-c7e668620fc0', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'artifacts-matter', 'add', 'benefit', 'Its constructs count your artifacts' from unnest(string_to_array('
4c6a0c30-b547-4eff-8ff4-0ca25803c076', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'cast-spell', 'add', 'benefit', 'Pays off when you cast spells' from unnest(string_to_array('
23a79523-4be0-4d17-80aa-5ea024cb3463,
2631130e-63e2-43a3-914a-648e76722203,
3405c8a9-a8d6-4b45-9b64-94141076603b,
ac141679-6ada-49a8-b225-d1a20c3838db', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'combat-start', 'add', 'benefit', 'Works at the beginning of combat' from unnest(string_to_array('
5c4e9401-537c-4bf6-bd07-d2abc43612c9', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'combat-trigger', 'add', 'cause', 'Has or gives an ability that works when it attacks' from unnest(string_to_array('
2034d41b-5e77-49a6-884e-d3a6017f84d0,
4601e4c7-74bc-44ce-9274-68ba79f8aae1,
542e7d60-3fc8-46e2-8786-f7c8b3d4c979,
6290233b-b015-4909-8aba-bf8d65cc37b5,
63394e24-a456-4cc6-9885-8c62447b050a,
b9080653-87cb-4443-a4a3-36637d5ad165,
cdaefc96-4560-43bb-9514-bf87657bd481,
ce184565-71fb-4e23-b45b-8786727d21f7,
d7d59fef-1401-464b-b1bb-ee5da92cde51,
eacfe895-5106-437c-b8c1-2ff03c107744', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'connect', 'add', 'benefit', 'Pays off when a creature deals combat damage' from unnest(string_to_array('
01635d21-aeda-4754-9d94-68fcd0cd6556,
37b7f044-f57b-4d13-82be-46fd01f1dba6,
f557aa26-8b79-4116-9249-a067b21b88ef', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'counter-off', 'add', 'cause', 'Takes -1/-1 or any counters off your creatures' from unnest(string_to_array('
02765930-e15e-4cc1-ac0d-040334a9c5bc,
84be8354-0bfa-4df1-868a-13197bd49191,
b8c748ed-7ba2-4f92-a9de-5080382c2fc2,
c56e6715-80bc-4f9d-86ef-7c31b1ef0a17,
ebe988c1-96e0-4a99-86b5-d948837545de', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'creature-spell', 'add', 'benefit', 'Pays off creature spells too' from unnest(string_to_array('
f633c16d-d943-421c-ad18-af35db9ec9fc', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'crime', 'add', 'benefit', 'Waits for you to commit a crime' from unnest(string_to_array('
5915039b-3dbd-4a49-8bd3-23ff0fd9c90a', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'damage-proof', 'add', 'cause', 'Keeps a creature from taking any damage' from unnest(string_to_array('
c01d6fde-1bd2-4412-932a-9bc97d4e5aef', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'deadly-cost', 'add', 'benefit', 'Could cost you the game' from unnest(string_to_array('
096eac52-00c2-4439-b2f3-ff555d15ec88', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'direct-damage', 'add', 'benefit', 'Pays off damage from your other cards' from unnest(string_to_array('
4d97b9d1-1138-40da-b593-8065ea6ed7b3,
557bd3c9-1c60-480d-9650-30c317506097,
b110b8e6-859b-4370-aceb-b21c6cf61532', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'drawback', 'add', 'benefit', 'Hurts or limits whoever controls it' from unnest(string_to_array('
0868ebbb-2fe9-4f53-9697-acad8cda5ec1,
096eac52-00c2-4439-b2f3-ff555d15ec88,
1e8f17ab-4616-44de-adfd-010882cfcd42,
3f79780a-accd-4782-94a8-a6e71fb3ada7,
4b96c22a-0d5b-44fd-b326-5f3ffcc3917b,
5520ada0-f173-4b5e-a0b8-a5938a1c0a4b,
67a9357c-4713-4e01-a60d-532bf0dd80b6,
752b5a97-e2f7-43c0-b8c8-2c1efbbfbd2a,
785c306c-471c-4699-8ab2-43c253d569cf,
8b34b211-985b-4934-bb3b-8e6672685ac2,
edadd0bf-15c8-4e9c-810e-2edfd77a9d01', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'equipment', 'add', 'benefit', 'Counts the Equipment on the creature' from unnest(string_to_array('
dfedb968-f27c-4117-aff6-da707dd43e82', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'flying', 'add', 'benefit', 'Helps your creatures with flying' from unnest(string_to_array('
4cfaa5cf-cc3d-49a7-9544-38a8bb7e9ec1,
b9bacb46-fd1d-459b-81c2-d7d08fe73848', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'formidable', 'add', 'benefit', 'Needs creatures with enough total power' from unnest(string_to_array('
69924636-138e-4baa-a378-0fd7df5b847d,
7cb9e29f-835f-4155-a2a5-4b778866c773', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'gives-away', 'add', 'cause', 'Gives your creatures to an opponent' from unnest(string_to_array('
c5c19d6e-16d5-4d24-be2d-c63646bdf00c', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'go-wide', 'add', 'benefit', 'Counts your creatures' from unnest(string_to_array('
b8a3440a-03c5-444c-a1de-252524c3db82', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'go-wide', 'add', 'benefit', 'Grows with each creature you control' from unnest(string_to_array('
5c4e9401-537c-4bf6-bd07-d2abc43612c9', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'hand-size', 'add', 'benefit', 'Counts the cards in your hand' from unnest(string_to_array('
2876e74f-a242-4995-9702-0b737a1ab67a,
8f6a3dcf-32e0-48c7-9265-0e298df4a5e4,
e41e8754-028c-4399-b530-de9e134d04b0,
e728a67f-764c-4d4a-81a2-7580ef9d6244,
f8d2a94f-7be1-4b17-8556-398dde531360', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'heroic', 'add', 'benefit', 'Pays off when a spell targets your creature' from unnest(string_to_array('
06c12fcc-1c08-40a0-a0da-e139c42f083f,
378fcd0f-1096-4769-9149-55b4a889ff56,
3c067dbb-934b-4ebb-a656-8541349a4b2a,
3ee451e7-2b2f-4ce7-af96-540bba555c60,
3f4e300a-ec5c-42f3-a97b-d58e62abe22b,
4a67946e-8903-4994-9641-d31fbb62082c,
4c340b82-22e1-445a-b236-82471b442031,
55ad6a6b-1c44-4397-86ae-dd9221892b22,
6058fab1-9878-42b7-93be-b0a5aa99bd6d,
685181dd-0124-4c76-9270-f9dd17e6a221,
716b3ea2-45b7-4a8f-af72-de7f4e510eff,
76703951-f42f-4e1d-af51-e1e06a89bd5e,
8845ba0d-c2f4-49e4-b06e-54a06a8297e0,
9bdc1e63-1cf9-4ddb-a7d5-f2a2eb91bdfd,
9d3f1b93-ec3b-47eb-bd93-89890fd33ccb,
9ea14a03-c6a2-49ec-953d-4249a2c27e1d,
9f7d5e1c-bf5b-4ab9-bd6e-2627b4d22b36,
9fba3097-d53f-4ea4-b5d2-8adddaa09524,
aa219936-661b-4ccb-8741-78b70cff2b1a,
bbf873c2-94c1-46b8-912e-e29e48e0212c,
ca02cb31-9850-48bf-bc8d-ed86a4d4d4f7,
dfeb239b-8904-4ef0-9a91-edc901b0c49a,
e05f3236-dc82-4353-87ab-d26ae7caa0e7,
eafd7ba5-691d-4f8d-94bb-70a5612245a1,
ebedff30-ae43-4861-aab2-afe1fc88337e,
f69574dd-097f-4908-9cab-344b0eb39c62,
f7b754d3-9863-420d-895d-00e70b8b078a,
fa09e18c-e7cf-4f08-9cc4-324e36594063', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'hits-again', 'add', 'cause', 'Can damage a creature again and again' from unnest(string_to_array('
0ae74149-60fc-407a-8782-8865458606b5,
0cb76b04-d9c3-46fc-a3f2-5f0cb0d91761,
10db57b4-f895-4514-b610-2252ba676353,
11765eaf-87a1-48bd-90c1-7a5f21be5918,
12436f2f-eaed-4b46-8570-81316ce15962,
13f58292-9b78-4cd1-a16e-b1779a170d33,
15fb3a7a-a6c3-4bef-9f72-1d04b623063e,
1b36eb85-0b1e-41fb-8ecd-dda13c4feffc,
1d6925f3-d132-4fa1-bde0-82d0128c319f,
22d9eef5-0f86-4d1a-bde0-65b990d4be75,
23270e4a-a222-4ffb-a946-d0e20d665187,
2588f348-d7a3-46c8-9ace-dca53ed5ef99,
2842217a-173e-4879-8b25-fefe2fc1123f,
28c46eb7-bdfc-44b9-b7e9-b073260851f0,
2a800427-ff8c-4b3c-baee-85211b70656d,
3407eb6e-b74d-4159-a801-d7163937953c,
3641ceef-4f26-4647-ac12-c958524d68ca,
3690ca72-c925-42ab-acc2-7cc1fda05789,
372a01f7-6e58-4424-9405-0ee4acbb9346,
39bbc4cf-53fe-47dd-8ba3-1a59b1fa7dd1,
3a310554-3f69-4158-bb94-9d6965c7125a,
3aa4c374-b146-4890-a8e1-717f214d9741,
410acdbc-3a00-49db-a712-ad970d24b363,
4243baf6-9ac2-4f87-988d-3ebf5e177f3b,
438546b8-0b67-4bec-a43b-f2fc7449c90e,
453e72bf-a682-4ec8-9cdd-799f2acb3862,
49b86b51-e1ef-4e27-84d2-66166481e0a5,
55e4b27e-5447-4fc2-8cae-a03e344600c6,
5c7f02ad-1daf-4d1a-bef0-0b2064f9b67e,
5ef498fa-31d5-4eca-873d-6b2b1f7f9a3c,
66914a34-59b3-48a0-9305-ebd956d34f02,
68af06fd-a715-47c6-b439-c9fcb1b01a1d,
71a176ce-cbe7-4cec-a2ca-58abf59ad964,
851a2214-5f87-4e5b-b099-1c5c90784a97,
85842fa9-e7e8-4380-9034-c93a5497d3d8,
86084ed9-b8bb-4289-9579-6056194787bc,
89505f24-6c96-4062-8171-1851f7e7395b,
8c5a6c0e-53a3-4fc4-bb6e-c52f4d0e9490,
c28a7641-49e3-43b1-a366-8d6e9c8dab9c,
c939e74d-4206-4ad1-bdaa-84103db0ac41,
cd5bc95d-4915-4c5a-9b57-2730adf69797,
da0042a7-89a1-4500-b689-b0ea7cab5ed8,
ddc7f59a-bbb1-4ba1-82c8-6813fd191940,
ea5103f5-27e0-4eb1-902c-7f34652d6bf3,
ee45b588-b424-49d3-9e37-270f2ae9490d,
fd5fc69e-1bba-4f39-88c1-5966fa941f32', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'huge', 'add', 'cause', 'Can grow to 7 power or more by itself' from unnest(string_to_array('
087c8c0e-a91c-4e3c-8387-9312db01f343,
126e9140-2c05-4c00-8b01-5653456c736a,
12aba1d4-477f-4d36-96bb-c3c7bbd51b75,
19a11c33-269a-45d3-86c7-827965053f26,
2076b2a7-6e07-4b6d-ae17-c1cfd0961022,
24adb147-95b2-4854-86a5-17d43f904601,
67389ccc-dacc-4ce3-a9a2-f551a0d6e9d3,
79676f10-9fca-4bca-acc5-6994955142b4,
7b8f1458-c638-4907-9363-f7cc22d04605,
7e60a641-1f2d-45ff-b3f2-d389be938b22,
87354a7b-01be-419e-b383-4c28e12a2f2b,
8f780497-23bb-44c3-982c-e2b8a7a29999,
927fb139-0493-48be-8cc4-2c7d854d6a55,
a0657586-0404-4bb0-a92d-25f040d560c1,
a34a70b8-02e5-4e8c-a9e7-b21c5a11dddf,
b22f4797-c74f-4d95-9528-c16c2bc4c05b,
c38cc5fe-936a-4d61-a816-9be773ae1d02,
c53ba31a-ba27-4e17-9a92-311acb1cab29,
efd93428-88a5-4f7b-95f3-1d6eec069a4c,
f0ad4a60-ce7f-4117-b8b0-266ffd0447c2', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'keeps-board', 'add', 'cause', 'Regenerates each creature you control' from unnest(string_to_array('
2df404eb-fbfb-4902-b52b-71225b898dd4,
39da2aa8-f4d9-44f6-a446-488beaec821f,
dcf503b5-c7ef-49e5-87ed-3b8758197446,
f0ab7166-9fcf-46e5-af2c-b7f628db4789', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'lands-matter', 'add', 'benefit', 'Counts your lands' from unnest(string_to_array('
08e8a63c-9fcc-48cf-a9af-15cbaeec943f', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'lifeloss', 'add', 'benefit', 'Waits for opponents to lose life' from unnest(string_to_array('
634475d9-a1d7-4146-9a37-645d3d162af1', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'opp-graveyard', 'add', 'benefit', 'Works better the more is in opponents'' graveyards' from unnest(string_to_array('
0f264e5b-264e-4e97-9a8d-8ae1d6a286ce,
839748e7-ccb4-421e-9626-b6d8be9390ab', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'raid', 'add', 'benefit', 'Needs you to have attacked' from unnest(string_to_array('
04cffc41-05da-45fb-82da-2c4d4108c7e1,
76771556-3eb7-4f87-aaeb-32ea81105aa2', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'recall', 'add', 'cause', 'Returns your own cards to your hand' from unnest(string_to_array('
2cce7250-f8f9-4c0a-87b1-ba3c5b8ed6b3,
444d50dd-a44a-42db-bbf6-d0978e3bd6a3,
67a52a74-9474-4f4e-8785-6ff54078a8ca,
8651da8e-9b2c-4530-a521-aea490ad88d4,
8b21062e-97b0-4967-96df-30e8309f4fba,
8ecd3743-7c32-41ce-9ac1-c8c855a47302,
abfde51c-dfe7-4382-8aa2-f0a7ac1b7048', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'self-untap', 'add', 'benefit', 'Untaps itself as part of an ability' from unnest(string_to_array('
06af8e20-6f60-400d-9120-c99311232dde,
16c46eaf-7a31-4957-ab7c-ff07fbbd9ddc,
1a8d7714-a566-4195-8605-550929584c61,
3f03d0e6-c7c0-484c-bb65-b8cbf0bd802b,
44f3241f-af82-4f2e-b15d-7f279bf6e816,
681d07e6-234f-4544-a2ea-bfbefe6b0b36,
8485cfaa-1dbf-432b-b5d0-92a6aa6a329b,
a4441c7d-e22a-4e19-8365-34d52da9fe86,
ad43ccce-3052-4817-8c46-f5c23cb49300,
ad97333e-733c-402f-8ca3-e836c96b843c,
e26f7255-8b18-47d6-aafa-22ca22c35d2e', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'self-untap', 'add', 'cause', 'Can untap itself again and again' from unnest(string_to_array('
066dfefd-eef5-4c81-8e8a-310bac01674f,
116eea43-4235-4608-8c6a-599e860ae2f1,
228fbae1-423e-461d-b8c3-55786938a3cb,
275f70e9-a5b8-4eeb-935d-8f4cffc3293b,
4369adc8-d8e0-4d51-b2a9-7e4a8dfd9f8f,
458800d3-47b7-4f28-8371-25c8d1e60011,
47bfee3e-34b4-4b89-aaf8-f74e0c3d3c62,
4dab6a96-4376-4aea-983d-406167993214,
5c367b7d-3cb4-45db-b836-dad953efce15,
61f3e964-6bea-4543-992e-3e36404bf628,
68f84643-c0f9-4d31-ba2e-38b65ab45d04,
6f6b8e14-c247-4dfd-8b39-38c7a5f2f354,
75070eaf-c931-46e5-9aa1-b849e33580c6,
76f5445a-5193-4794-8593-b44f961334b6,
7c0e4731-d384-4f63-a36c-b571d8f79922,
8039df5c-b26b-4277-8226-4c08a5a69fbb,
8281f2b9-e81b-48da-812a-8713b2adf8ab,
84dffb4b-02d7-48e4-9a95-43f88cd52bf3,
8e0f93d7-7208-4902-bd92-e7bf66d35fef,
96232342-3ec7-4740-a114-969537b8f2fc,
980cd7d5-a511-49ab-bc52-08b71c65db76,
a1841bcc-738e-4f4b-a88f-571a93c59ad7,
a35ff288-0ba0-47de-9848-4ff4bef6b91b,
a3d8c0f8-ebe8-4e28-bef1-e2a45c0d86d5,
a4154dac-3f6d-4f8f-a769-9f5b8acecda7,
a680d1ab-99f2-43d0-b289-5fdba4083d03,
a7b6cd8b-1bed-4742-8c97-8be4edbfc8ee,
b2b0a5d0-0084-43a4-b6dc-e893ef42cdb7,
bc5a7015-c13b-4d92-8afe-50b7956c14dd,
bca4d45d-cae4-46f3-b5ac-22fbac59fe56,
bda87ca2-91d0-48fa-bb82-a3396f0438ac,
c1c78144-b335-4d22-a668-9173ab6a0d04,
c3700173-d23a-4b73-b710-72aae82f0dfd,
cc4e8b8e-f615-4842-84c5-d6154986b666,
ccaea194-4b21-4485-ba08-d8d030c9418d,
cd8a90a7-5502-405f-a49e-ad4252872595,
cf5bd3a4-3899-4c25-ad1f-f1778c1d9c60,
d81285b7-a718-411a-8be3-ecc0cfe0bcb0,
d8dd601f-3615-4cef-b837-52329cb361f8,
dad36dc0-39aa-46f9-819b-cad7a578c037,
db1ea6e0-4076-49dd-92f7-7e6d7eb65a27,
dc2b1863-b45c-4213-ad89-5e39432daca7,
dc9b963e-eae7-4919-a5a9-16aad04e4b22,
de80c742-4da0-4d67-9711-2b4e6452e2d0,
e554646f-27c0-49b3-a92c-2191e87d87b7,
f064a39e-ebb3-47b5-bd06-f39b02b95eaf,
f5430b0e-e77f-47b8-ae6d-30bcff4d7e35,
f80df9c4-f682-4a70-81fe-03c7c5c256e1,
fbf074b2-d650-43b2-b8b8-d7a778dfd27e', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'tap-ability', 'add', 'benefit', 'Deals damage each time it is tapped for mana' from unnest(string_to_array('
5979310e-38c8-489f-ab9e-2723af98a3a5', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'threshold', 'add', 'benefit', 'Needs enough cards in your graveyard' from unnest(string_to_array('
594f6881-c059-46f8-aa4e-7151d502de73', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'toughness', 'add', 'benefit', 'Creatures deal damage by toughness' from unnest(string_to_array('
d9c2e674-11a9-47f0-8790-a53b62c43fe6', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'valiant', 'add', 'benefit', 'Pays off when a spell or ability targets your creature' from unnest(string_to_array('
0ff11a61-6fe3-4c70-aba8-417023a5e54e,
3c3067c4-0ae0-4c6a-9174-e3c981a20235,
3d19823a-dbb8-4384-81f4-5c6818b7f46d,
4ca66b33-28c2-4d0d-8a44-9d891ab13e18,
7a0514d0-db8f-402d-abf1-cddda87405cf,
b80415cd-5887-4146-852e-73119fcd3ec6,
c112852f-61d5-4b94-b864-c7d0b5333b29,
c8c110db-4d98-4087-a3b0-c7fe88b5e38a,
cff434e1-e567-4a80-8dc5-593d70b0f348,
e58a5631-dd00-4b1b-a2aa-2558bb0ff62f,
ff92fa60-f0fe-496e-8155-d9d6f5af651b', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'vivid', 'add', 'benefit', 'Counts colors among your permanents' from unnest(string_to_array('
61c2a2cb-6424-4a20-81fb-f8e15a8f95ce,
9aace0d3-89e6-4254-b96f-ee3a878f2f91', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'aura', 'change', 'both', 'Counts the Auras on the creature' from unnest(string_to_array('
dfedb968-f27c-4117-aff6-da707dd43e82', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'clues', 'change', 'both', 'Waits for you to sacrifice Clues' from unnest(string_to_array('
6588ea9a-658f-40d9-a64b-3a418ab81183,
b401179f-eded-4973-8182-df4627133886,
e7504407-bb72-4baf-be4a-8152e4198e2b', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'cycling', 'change', 'both', 'Waits for you to cycle cards' from unnest(string_to_array('
535e2af0-7b08-4026-b1bf-87626407dd42,
6de20c2c-b8a8-4f12-897b-a2f55d7eed87', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'enchantress', 'change', 'both', 'Draws from enchantment spells' from unnest(string_to_array('
11f17f85-ca97-4551-838f-7cb32f0e5f10', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'etb', 'change', 'benefit', 'Waits for creatures entering, and brings none itself' from unnest(string_to_array('
25fe4df1-abf7-4f17-9e0d-57e414697400,
9d18253d-a38e-48a4-80bf-aa8fe5283584,
ab56f7cf-9538-45b5-a657-1e2ebef1e92b', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'flying', 'change', 'both', 'Helps your creatures with flying' from unnest(string_to_array('
270d14b2-07bc-46bc-918f-658102265ccf', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'food', 'change', 'both', 'Waits for you to sacrifice Food' from unnest(string_to_array('
d8f7d4c8-bc50-4bcf-b930-797dcb3c2a21', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'hand-size', 'change', 'both', 'Counts the cards in your hand' from unnest(string_to_array('
7fc6a5c1-f0da-42f6-93d0-6d94467e2ac0,
f7907327-4df3-4bb2-a274-03d9e266af2f,
ff6bc9f5-5a83-42d9-b1a4-f0979aed28ad', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'plus1', 'change', 'both', 'Pays off creatures with +1/+1 counters' from unnest(string_to_array('
043ded41-2506-4dab-91c4-142d9287e7d7,
a7157ec5-9e6a-4771-b3db-6760640d6c6c,
e54ad5a1-e79d-42db-a3e9-5caecae62c9f', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'self-untap', 'change', 'both', 'Can untap itself again and again' from unnest(string_to_array('
17661062-928c-4e33-a4f3-92ddc9d8c817,
19f233b2-8be6-4172-abf9-b132fc3393d9,
1a8b7792-e105-40c8-b1b4-ab1a8f3731d8,
3835cb81-b6e4-4be8-9d49-8307ddc2e1a2,
5d8c4172-eb14-47a4-993a-6d68906a26c5,
769748a8-d861-46f9-8fcd-18c3f0585bd6,
772bcee1-ab91-4fd6-afb1-1125620c74a8,
793f29ac-8a5d-49bf-91e8-a32f771268f3,
a17633aa-b1a7-4ae5-b051-6747975d8a2f,
a2aa2c8f-7058-4020-9881-663b104ea051,
ac143b8e-f993-4989-8833-e26dc9faffa4,
c04b4323-db6a-4ab1-99b7-eef3acad3c4f,
cb814e16-acf7-41d5-a357-1323dcc369f3,
d82618e7-494a-46d0-a19e-9cc647f96cfe,
df6d9787-b423-4067-adf4-c09dcee1329e', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'spellslinger', 'change', 'cause', 'Uses opponents'' instants and sorceries, not yours' from unnest(string_to_array('
863a148c-596a-492b-b68e-3e1cbfcb140f', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'any-type', 'remove', null, 'Changes only itself, or nothing' from unnest(string_to_array('
33b1379f-b329-42cd-92ed-4811d44ed8dd,
79d577a8-53c0-4220-bc0e-70764d72d5fd', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'aristocrats', 'remove', null, 'Sacrifices everything you have as it leaves, so it isn''t a sacrifice outlet' from unnest(string_to_array('
33300e69-29f6-41e4-92ab-82d8b018b217', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'artifacts-matter', 'remove', null, 'Having artifacts doesn''t help it' from unnest(string_to_array('
c24b0c7d-1a4b-4eca-8d83-9e81ed3b3b27', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'attackers', 'remove', null, 'Attacking with many creatures doesn''t pay off here' from unnest(string_to_array('
bad6a5a9-7010-418d-b042-182926aa999d,
dd35a377-0865-4b25-bd0f-aaead29a9f0e', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'bad-counters', 'remove', null, 'Gets better with more of its counters' from unnest(string_to_array('
2346be19-7344-4f11-be2c-a22750cb7e1d,
3cc857b4-3cc7-44d5-9c51-ef819d1289c6,
42b2c6d0-e0da-41b0-8876-f17dbe5db79a,
451e35dd-e0b5-4157-8511-bacb315e19bd,
66ae3349-ad37-47da-8ccc-3e1cdddb32a9,
688c232f-385b-4bd5-aed0-e55059111fb3,
796009b3-73b5-42c0-a490-66f12be5a42e,
7b31ecf8-5266-4376-ace0-8b873706c4ea,
95921d1e-0487-4274-b797-8652e94fc4bc,
b3235d21-ce52-4a99-a2fe-99b0fe7cc8bc,
b9526bd5-ed83-466f-8819-e9a8487bbe77,
cf032b80-00d5-42fc-9e1a-16072b5fed55,
cf938a60-23ec-4834-a3cf-391a7b04747e', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'cast-spell', 'remove', null, 'Watches spells other players cast, not yours' from unnest(string_to_array('
81ba3a33-0e04-4f68-9a42-1dd717733b57,
8be368dc-6212-4627-989e-077eea78f30d,
da1035c4-bafe-434e-b1bd-5b08960d4c91', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'counter-off', 'remove', null, 'Doesn''t take off counters that hold your cards back' from unnest(string_to_array('
0ecb35b3-5bd1-4467-a4a3-ce468023ced2,
38de7183-81ef-4a79-b231-7195ba89a281,
3d3fd8a2-78d4-4f52-8fcd-0c6fa93f0043,
3d98a656-1737-486f-9b25-449b7c871d1f,
631d0de7-4810-4bc3-b86b-8e2505ed91f4,
8c489e39-b9ff-400f-a855-3cddf7e112e6,
9505f124-f152-48ce-b0d3-097abdda8e3e', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'damage-proof', 'remove', null, 'Stops damage from one kind of source only' from unnest(string_to_array('
0e6ff89e-9ae7-4dc3-98b7-05401c5df266,
3247fca3-7458-47ee-875b-c55f2a3e2962,
65b3a40e-1d2b-4b24-996f-c935414ded7d,
7d08d128-863c-4cca-837f-847ff44acef5,
96bcabee-e84e-409f-8439-80f5308d73e9,
9bd3a4bb-cc12-4e5f-a33f-77ab0c7788db,
a7887b24-977d-4a40-bb30-4bf467e5dba6,
ad5e2cb0-00d7-4dad-b20e-23bd41ada398,
bbf183bc-d502-4432-8202-f29f60c08396,
df344469-1177-4168-91af-3621b2a65182,
e31d4be7-cd24-4287-b8ca-66f8612731a6,
ecfa6791-938a-4159-92bf-ff2b0ce69523', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'dies', 'remove', null, 'Watches opponents'' artifacts, not creatures dying' from unnest(string_to_array('
435df16b-3dd4-446e-a643-f9478aaa47c0,
c24b0c7d-1a4b-4eca-8d83-9e81ed3b3b27', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'enters-ability', 'remove', null, 'What happens when it enters is a drawback, so you don''t want it twice' from unnest(string_to_array('
3469463e-ed4d-44bb-81f3-42bbe09d34ad,
8d0213d7-9e25-49d2-93fa-1d346cb2e869,
9c2f25af-0b16-488d-9249-026a84bdb27f,
ab431f93-73bb-49d9-9321-a0712f096ed7,
f432eb6a-f1bf-4ce7-b915-1488dccb4bb9', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'etb', 'remove', null, 'Creatures entering on your side don''t trigger it' from unnest(string_to_array('
2769751d-ca67-4d6e-93c9-9587367ae8ab,
bc0daba2-c51c-44b0-a4a3-806f2acd9aa6', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'etb', 'remove', null, 'Exiles creatures as they enter' from unnest(string_to_array('
3ec7ae18-b203-49bd-95f9-ad5482459a23', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'gy-count', 'remove', null, 'Counts opponents'' graveyards, not yours' from unnest(string_to_array('
0f264e5b-264e-4e97-9a8d-8ae1d6a286ce,
71c714a2-baa9-4082-bc8e-ceadbea231e0', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'hand-size', 'remove', null, 'A full hand doesn''t help it' from unnest(string_to_array('
dade5835-ccaf-45e3-b9a3-46017e0384b3', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'hits-again', 'remove', null, 'Deals its damage once' from unnest(string_to_array('
177c1f2d-abb9-40ea-afe4-141b08fdeabb,
46ba09a7-42e4-42cd-911c-71d0ade01180,
6a0a7b02-10e6-4dbf-8356-659095519480,
7edb3d15-4f70-4ebe-8c5e-caf6a225076d,
8ba0e831-054a-4e01-92ed-2845bd2fa12f,
c8f08704-7330-4fa9-b456-2e96aa252a2c,
f95f7b0c-2dd6-46e1-ae02-f51d275e7120,
fee18f57-4ae5-4df8-af3b-f82ed2157ac3', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'huge', 'remove', null, 'Doesn''t reach 7 power' from unnest(string_to_array('
003bf21f-6815-4098-a186-aa15f5947541,
35a717ea-bd32-4714-b402-de7f15398e52,
48b891b6-3175-4864-bb98-af131098c557,
5f0be4ce-898e-4849-ab8f-a85fb05c3017,
625fd230-475c-4caf-b2a1-6baf66846d97,
6b79404b-2fae-41fb-994c-d4cd895e8f09,
a8730922-3f47-4c07-bdd5-4a0f557a3d3d,
b46294cb-9971-415e-90d1-a02c44cd1391,
c501e577-5137-4dd6-b923-95408b78258a,
eab4241d-a0d8-4914-85a4-56bc4ff718f2', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'modified', 'remove', null, 'Counts Auras and Equipment only, not counters' from unnest(string_to_array('
dfedb968-f27c-4117-aff6-da707dd43e82', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'noncreature-spell', 'remove', null, 'Punishes or stops noncreature spells, so your own don''t help it' from unnest(string_to_array('
5d96170f-14dd-496e-a485-bd3b9eedfe02,
82e6da87-f8a4-4897-bf0f-c0f2cd06b8b1,
953a2bd3-5bca-41fc-8785-66b2d7fa381a,
95aae5ba-7634-4cad-a0be-496c3398fa3c', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'spellslinger', 'remove', null, 'Uses opponents'' instants and sorceries, not yours' from unnest(string_to_array('
36b67014-0507-4976-ad52-a2a36676197d,
6556c4c0-b10d-4208-821b-0c0a49abd188,
7a3e50a5-c163-4c41-b62d-d52c233c55b7,
839748e7-ccb4-421e-9626-b6d8be9390ab,
8f1123dd-19b7-402b-8ecd-ab62494c9fd5,
f21ce158-2925-4658-ab7b-b73718d31965,
fd36cc16-d3d9-4c9d-9d28-bbe7e5459d75', ',')) as part(raw)
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-17', trim(both E' \n' from raw), 'storied', 'remove', null, 'Wants Sagas only, which it is already marked for' from unnest(string_to_array('
8c709873-84b5-46c2-bb29-85b041a6df88,
a08f79b7-d66f-47da-9670-afd7409c0c5c,
e41be9ad-3717-4f25-a8e0-c9947a2a0227', ',')) as part(raw)
on conflict do nothing;
commit;
